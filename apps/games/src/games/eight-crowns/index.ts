// Eight Crowns, Tim's pick from the six mash-up game ideas: "Eight heirs. One broken crown. One brother you lost."
// The Crown of Aldermere shatters into eight pieces and each player is one of the eight heirs. Find the shards out
// in Thornwood (adventure), rebuild the town in peace seasons, hold the Crown Altar in war seasons, play feast-night
// party games, vote in the council, and finally face the Hollow King, who turns out to be your lost brother Cael.
//
// Up to 8 players. Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby
// otherwise, codes and QR links, Party tickets, Shift+click to host.
import './style.css';
import QRCode from 'qrcode';
import * as THREE from 'three';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { onBoost } from '../../hub/boosts';
import {
  BELL, BK, BUILDINGS, HEIRS, KEEP, MAREN, MAX_PLAYERS, NODES, NODE_INFO, PLOTS, SHARDS, TOWN_R, WORLD_R, heightAt, step, type Body,
} from './world';
import {
  DEFS, EK, ES, FEAST_WIN, Host, MAX_LVL, PS, cleanKingdom, popcount, xpNeed, type KState, type Kingdom, type Save, type ToFriend, type ToHost,
} from './sim';
import { CHOICE, DECREES, ENDINGS, INTRO, REVEAL, loopWar, stepAt, type Line, type Slide } from './story';
import { View, type ShownP } from './render';
import { GROW, LANES, OMENS, ORDERS, POWERS, orderCost, tier, upCost } from './kingdom';
import { RARITY_COLORS, RARITY_NAMES, SLOT_ICONS, SLOT_NAMES, charmMul, cleanGear, describe, type Gear } from './loot';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { musicEnabled, playSong, setMusic, sound, stopMusic, type Song } from './audio';
import c1 from './art/c1.jpg';
import c2 from './art/c2.jpg';
import c3 from './art/c3.jpg';
import c4 from './art/c4.jpg';

const ART = { c1, c2, c3, c4 };
const GAME_ID = 'eight-crowns';
const TITLE = 'Eight Crowns';
const NAME_KEY = 'eight-crowns-name';
const ME_KEY = 'eight-crowns-me';
const KINGDOM_KEY = 'eight-crowns-v1';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const FOE_ICONS: Record<number, string> = { [EK.thornling]: '🌱', [EK.archer]: '🏹', [EK.golem]: '🗿', [EK.knight]: '⚔️', [EK.ram]: '🐏', [EK.drummer]: '🥁', [EK.wraith]: '👻', [EK.witch]: '🧙', [EK.colossus]: '🤖' };
const RANGED_ROLES = new Set(['mage', 'ranger', 'healer', 'bard']);

function loadMe(): { lvl: number; xp: number; heir: number; gear: (Gear | null)[] } {
  try {
    const s = JSON.parse(localStorage.getItem(ME_KEY) ?? 'null');
    if (s && typeof s === 'object') return { lvl: Math.max(1, Math.min(MAX_LVL, +s.lvl || 1)), xp: Math.max(0, +s.xp || 0), heir: Math.max(0, Math.min(7, Math.floor(+s.heir || 0))), gear: cleanGear(s.gear) };
  } catch { /* fresh */ }
  return { lvl: 1, xp: 0, heir: Math.floor(Math.random() * 8), gear: [null, null, null] };
}
function loadKingdom(): Kingdom | undefined {
  try { const s = localStorage.getItem(KINGDOM_KEY); return s ? cleanKingdom(JSON.parse(s)) : undefined; } catch { return undefined; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="ec">
      <canvas class="ec-canvas"></canvas>
      <div class="ec-hurt"></div>
      <div class="ec-hud" hidden>
        <div class="ec-me"></div>
        <div class="ec-goal"></div>
        <div class="ec-right"><div class="ec-res"></div><div class="ec-btns"><button data-a="story" title="Story (Tab)">📜</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div></div>
        <div class="ec-team"></div>
        <div class="ec-orders" hidden></div>
        <canvas class="ec-map" width="180" height="180"></canvas>
        <div class="ec-cross"></div>
        <div class="ec-toasts"></div>
        <div class="ec-banner" hidden></div>
        <div class="ec-ko" hidden></div>
        <div class="ec-prompt" hidden></div>
        <div class="ec-bar"></div>
        <div class="ec-say" hidden><b></b><p></p><small>Click or press Enter</small></div>
        <div class="ec-touch"><div class="ec-stick"><i></i></div><button class="ec-tatk">⚔️</button><button class="ec-tsp"></button><button class="ec-tcrown" hidden></button><button class="ec-tuse">✋</button><button class="ec-tjump">🌀</button><button class="ec-tfly">🦅</button></div>
        <div class="ec-gear"></div>
        <div class="ec-loot" hidden></div>
      </div>
      <div class="ec-pop ec-build" hidden></div>
      <div class="ec-pop ec-vote" hidden></div>
      <div class="ec-pop ec-invite" hidden></div>
      <div class="ec-pop ec-menu" hidden></div>
      <div class="ec-pop ec-log" hidden></div>
      <div class="ec-cut" hidden><img alt=""><div class="ec-cut-box"><b></b><p></p><div><button data-a="cut-skip" class="ec-ghost">Skip</button><button data-a="cut-next" class="ec-go">Next ▶</button></div></div></div>
      <div class="ec-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ec')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ec-canvas');
    const hud = $('.ec-hud'), screen = $('.ec-screen'), meEl = $('.ec-me'), goalEl = $('.ec-goal'), resEl = $('.ec-res'), teamEl = $('.ec-team');
    const toastsEl = $('.ec-toasts'), bannerEl = $('.ec-banner'), koEl = $('.ec-ko'), promptEl = $('.ec-prompt'), barEl = $('.ec-bar'), sayEl = $('.ec-say'), hurtEl = $('.ec-hurt');
    const buildEl = $('.ec-build'), voteEl = $('.ec-vote'), inviteEl = $('.ec-invite'), menuEl = $('.ec-menu'), logEl = $('.ec-log'), cutEl = $('.ec-cut');
    const gearEl = $('.ec-gear'), ordersEl = $('.ec-orders'), crownBtn = $<HTMLButtonElement>('.ec-tcrown'), lootEl = $('.ec-loot');
    const mapEl = $<HTMLCanvasElement>('.ec-map'), map = mapEl.getContext('2d')!;
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
    let alive = true;

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0, saveTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; heir: number; lvl: number }>();
    let others: number[] = [], es: number[] = [], pr: number[] = [], it: number[] = [];
    let k: KState | null = null;
    const meSave = loadMe();
    let myHeir = meSave.heir, lvl = meSave.lvl, xp = meSave.xp, kills = 0, lastKills = 0;
    let myHp = 100, myMax = 100, myDead = false, deadUntil = 0, buffed = false;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    let body: Body = { x: 0, y: 0, z: 9, vy: 0, ground: true };
    let yaw = Math.PI, pitch = -0.12, flying = false, cdUntil = 0, spUntil = 0;
    let dash: { dx: number; dz: number; speed: number; until: number } | null = null;
    let kbx = 0, kbz = 0;
    let lastStep = -1, lastSub = '';
    let myVote = -1;
    const gear: (Gear | null)[] = meSave.gear;
    const gearPowers = () => gear.map((g) => g?.power ?? 0);
    const gearFx = () => gear.map((g) => g?.fx ?? 0);
    const wear = () => send({ t: 'gear', w: gear[0]?.power ?? 0, a: gear[1]?.power ?? 0, c: gear[2]?.power ?? 0, fx: gearFx() });
    let crown = -1, crownTold = false;
    let mouseX = 0, mouseY = 0.3, zoom = touchMode ? 15 : 14, rollCd = 0, rolling = 0;
    let aim = new THREE.Vector3();

    const writeMe = () => { try { localStorage.setItem(ME_KEY, JSON.stringify({ lvl, xp, heir: myHeir, gear })); } catch { /* full */ } };
    const writeKingdom = () => { if (host) try { localStorage.setItem(KINGDOM_KEY, JSON.stringify(host.save())); } catch { /* full */ } };
    const writeSave = () => { writeMe(); writeKingdom(); };
    addEventListener('games:save', writeSave);
    addEventListener('pagehide', writeSave);

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const myName = () => savedName || HEIRS[myHeir].name;

    // ---------- dialogue and cutscenes ----------
    let sayQueue: Line[] = [], sayTimer = 0;
    function say(lines: Line[]) {
      sayQueue = [...lines];
      nextLine();
    }
    function nextLine() {
      clearTimeout(sayTimer);
      const l = sayQueue.shift();
      if (!l) { sayEl.hidden = true; return; }
      sayEl.hidden = false;
      sayEl.querySelector('b')!.textContent = l[0];
      sayEl.querySelector('p')!.textContent = l[1];
      sayEl.classList.toggle('king', l[0] === 'The Hollow King');
      sayEl.classList.remove('pop'); void sayEl.offsetWidth; sayEl.classList.add('pop');
      sayTimer = window.setTimeout(nextLine, 4500 + l[1].length * 45);
    }
    sayEl.addEventListener('click', nextLine);

    let slides: Slide[] = [], slideAt = 0, cutDone: (() => void) | null = null;
    function cutscene(list: Slide[], done?: () => void, song: Song = 'sad') {
      slides = list; slideAt = 0; cutDone = done ?? null;
      cutEl.hidden = false;
      document.exitPointerLock?.();
      playSong(song);
      showSlide();
    }
    function showSlide() {
      const s = slides[slideAt];
      if (!s) { cutEl.hidden = true; const d = cutDone; cutDone = null; d?.(); musicFor(); return; }
      const img = cutEl.querySelector('img')!;
      if (img.dataset.src !== s.img) { img.src = ART[s.img]; img.dataset.src = s.img; img.classList.remove('kb'); void img.offsetWidth; img.classList.add('kb'); }
      cutEl.querySelector('b')!.textContent = s.speaker ?? '';
      cutEl.querySelector('p')!.textContent = s.text;
      const box = cutEl.querySelector<HTMLElement>('.ec-cut-box')!;
      box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
      cutEl.querySelector<HTMLElement>('[data-a="cut-next"]')!.textContent = slideAt === slides.length - 1 ? 'Play ▶' : 'Next ▶';
    }

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome':
          myId = m.id;
          if (m.heir !== myHeir) { toast(`${HEIRS[myHeir].name} was taken, so you are ${HEIRS[m.heir].name}!`); myHeir = m.heir; writeMe(); }
          break;
        case 'full': break;
        case 'k': onKingdom(m.k); break;
        case 'roster':
          roster.clear();
          for (const [id, name, heir, l] of m.ps) roster.set(id, { name, heir, lvl: l });
          drawTeam();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; es = m.es; pr = m.pr; it = m.it;
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 7];
            if (hp < myHp - 0.5 && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 80); }
            myHp = hp; myMax = m.ps[i + 8];
            const dead = !!m.ps[i + 10];
            if (dead && !myDead) { deadUntil = now() + 6; flying = false; }
            myDead = dead;
            buffed = !!(m.ps[i + 13] & 1);
            crown = m.ps[i + 14];
            if (crown >= 100 && !crownTold) { crownTold = true; const p = POWERS[HEIRS[myHeir].role]; toast(`${p.icon} Your Crown Power is ready: ${p.name}! ${touchMode ? 'Tap the glowing button.' : 'Press R.'}`); sound('shard'); }
          }
          break;
        }
        case 'me': {
          if (m.lvl > lvl && lvl) { banner(`⭐ Level ${m.lvl}!`, 'You are stronger and tougher.'); sound('lvl'); recordBest(GAME_ID, 'Highest level', m.lvl); }
          lvl = m.lvl; xp = m.xp; kills = m.kills;
          if (m.heir !== myHeir) { myHeir = m.heir; drawBar(); }
          if (kills > lastKills) { recordStat(GAME_ID, 'Enemies defeated', kills - lastKills); lastKills = kills; }
          writeMe();
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; dash = null; kbx = kbz = 0; break;
        case 'dash': dash = { dx: m.dx, dz: m.dz, speed: m.speed, until: now() + m.secs }; sound('dash'); break;
        case 'kb': kbx += m.vx; kbz += m.vz; body.vy = 4; body.ground = false; sound('hit'); break;
        case 'fx': onFx(m); break;
        case 'msg': toast(m.text); break;
        case 'say': say(m.lines); banner(m.chapter, m.title); break;
        case 'cut':
          if (m.id === 'intro') cutscene(INTRO, undefined, 'peace');
          else if (m.id === 'reveal') cutscene(REVEAL, () => drawVote());
          else { cutscene(ENDINGS[m.id], () => banner('THE END', 'Thank you for playing. The kingdom lives on!')); recordStat(GAME_ID, m.id === 'heal' ? 'Healed Cael' : 'Defeated the Hollow King'); partyRoundOver(GAME_ID); }
          break;
        case 'loot': gotLoot(m.g); break;
        case 'feast':
          banner(`🏆 ${m.winner} wins the feast!`, `${m.score} points`);
          sound('win');
          if (m.winner === myName()) recordStat(GAME_ID, 'Feasts won');
          partyRoundOver(GAME_ID);
          break;
      }
    }

    function onFx(m: Extract<ToFriend, { t: 'fx' }>) {
      const near = Math.hypot(m.x - body.x, m.z - body.z) < 40;
      switch (m.k) {
        case 'hit': view.text(m.x, m.y + 0.4, m.z, `${m.n}`, m.c ? '#ff8a7a' : '#ffe07a'); if (near) sound('hit'); break;
        case 'ko': for (let i = 0; i < 12; i++) view.puff(m.x, m.y + 0.8, m.z, m.c === EK.golem ? 0x6a6e78 : 0x3a2a3a, 3, m.c === EK.golem ? 0.3 : 0.14); if (m.c === EK.golem && near) sound('clang'); break;
        case 'hurt': sound('hurt'); break;
        case 'down': sound('down'); break;
        case 'gather': {
          const info = NODE_INFO[m.c ?? 0];
          view.text(m.x, m.y + 1.2, m.z, `+${m.n} ${info.icon}`, '#fff2b0');
          for (let i = 0; i < 4; i++) view.puff(m.x, m.y, m.z, m.c === 0 ? 0x8a6038 : m.c === 2 ? 0xffd040 : 0x9a9488, 2.5);
          if (near) sound(m.c === 0 ? 'chop' : 'rock');
          break;
        }
        case 'fell': for (let i = 0; i < 14; i++) view.puff(m.x, m.y + 1, m.z, m.c === 0 ? 0x4a9a3a : 0x9a9488, 4, 0.25); if (near) sound('fell'); break;
        case 'built': view.ring(m.x, 0, m.z, 6, '#fff2a0', 1); for (let i = 0; i < 20; i++) view.puff(m.x + (Math.random() - 0.5) * 5, 0.5, m.z + (Math.random() - 0.5) * 5, 0xd8c8a8, 3, 0.3); sound('build'); recordStat(GAME_ID, 'Buildings built'); break;
        case 'shard': view.beam(m.x, m.y - 2, m.z, HEIRS[m.c ?? 0].glow, 2.5); view.spark(m.x, m.y, m.z, HEIRS[m.c ?? 0].glow, 40, 7); sound('shard'); recordStat(GAME_ID, 'Shards found'); break;
        case 'lvl': view.spark(m.x, m.y + 1, m.z, '#ffe060', 24, 4); break;
        case 'charge': case 'shadow': view.spark(m.x, m.y + 1, m.z, HEIRS[m.c ?? 0].glow, 18, 5); break;
        case 'nova': view.ring(m.x, m.y, m.z, m.r ?? 8, '#9ad8ff', 0.6); view.spark(m.x, m.y + 1, m.z, '#cfefff', 30, 8); if (near) sound('nova'); break;
        case 'rain': view.rain(m.x, m.z, m.r ?? 6); if (near) sound('bow'); break;
        case 'heal': view.ring(m.x, m.y, m.z, m.r ?? 10, '#fff6b0', 0.9); view.spark(m.x, m.y + 1, m.z, '#fffbe0', 30, 3); if (near) sound('heal'); break;
        case 'hymn': view.ring(m.x, m.y, m.z, m.r ?? 12, '#ffd040', 0.9); if (near) sound('hymn'); break;
        case 'howl': if (near) sound('howl'); break;
        case 'build': view.ring(m.x, m.y, m.z, 2, '#b8f0ff', 0.6); sound('build'); break;
        case 'slam': view.ring(m.x, m.y, m.z, m.r ?? 3, '#ffb070', 0.5); for (let i = 0; i < 10; i++) view.puff(m.x, m.y + 0.2, m.z, 0x8a7a6a, 4, 0.25); if (near) { sound('slam'); view.shake = Math.max(view.shake, 0.4); } break;
        case 'warn': view.warn(m.x, m.y, m.z, m.r ?? 4); sound('warn'); break;
        case 'burst': view.spark(m.x, m.y, m.z, '#c060ff', 20, 6); break;
        case 'poof': for (let i = 0; i < 8; i++) view.puff(m.x, m.y + 0.5, m.z, 0xe8e8f0, 2); break;
        case 'catch': view.spark(m.x, m.y, m.z, m.c ? '#ffd040' : '#8ae0ff', 10, 3); if (m.n === myId) sound('catch'); break;
        case 'crown': view.beam(m.x, m.y - 2, m.z, HEIRS[m.c ?? 0].glow, 1.6); view.ring(m.x, m.y, m.z, m.r ?? 12, HEIRS[m.c ?? 0].glow, 1); view.ring(m.x, m.y + 0.6, m.z, (m.r ?? 12) * 0.6, '#ffffff', 0.7); view.spark(m.x, m.y + 1, m.z, HEIRS[m.c ?? 0].glow, 50, 9); sound('nova'); sound('horn'); break;
        case 'hunt': view.beam(m.x, m.y - 1, m.z, '#ffd040', 0.5); view.spark(m.x, m.y + 1, m.z, '#ffe080', 10, 5); if (near) sound('bow'); break;
        case 'zap': view.beam(m.x, m.y - 1, m.z, '#8ae0ff', 0.3); view.spark(m.x, m.y + 1, m.z, '#cff4ff', 10, 6); break;
        case 'phoenix': view.ring(m.x, m.y, m.z, m.r ?? 6, '#ff8a2a', 0.8); view.spark(m.x, m.y + 1, m.z, '#ffb040', 40, 7); if (near) sound('lvl'); break;
        case 'drum': view.ring(m.x, m.y, m.z, m.r ?? 11, '#ff7a4a', 0.6); break;
        case 'boil': view.puff(m.x, m.y + 0.6, m.z, 0xffa03a, 3, 0.22); break;
        case 'gust': view.ring(m.x, m.y, m.z, m.r ?? 13, '#d8f4ff', 0.7); view.ring(m.x, m.y + 1, m.z, (m.r ?? 13) * 0.7, '#ffffff', 0.6); if (near) sound('dash'); break;
        case 'dive': view.beam(m.x, m.y - 1, m.z, m.c ? '#8ae0ff' : '#fff2c0', 0.7); view.ring(m.x, m.y, m.z, m.c ? 5 : 2.5, m.c ? '#8ae0ff' : '#fff2c0', 0.6); if (near) sound(m.c ? 'nova' : 'flap'); break;
        case 'order': sound('coin'); break;
        case 'horn': sound('horn'); break;
        case 'loot': view.spark(m.x, m.y, m.z, RARITY_COLORS[m.c ?? 0], m.c ? 26 : 12, 4); if (near && m.c) sound('shard'); break;
        case 'pick': view.spark(m.x, m.y, m.z, RARITY_COLORS[m.c ?? 0], 20, 3); break;
        case 'win': sound('win'); recordStat(GAME_ID, 'Wars won'); partyRoundOver(GAME_ID); break;
        case 'lose': sound('lose'); break;
      }
    }

    function onKingdom(nk: KState) {
      const prev = k;
      k = nk;
      view.setKingdom(nk);
      const s = stepAt(nk.step);
      if (nk.step !== lastStep || nk.sub !== lastSub) {
        lastStep = nk.step; lastSub = nk.sub;
        myVote = -1;
        musicFor();
        view.setRing(s.kind === 'feast' && s.feast === 'hill');
        view.revealKing(s.kind === 'ending' || (s.kind === 'boss' && nk.sub !== 'fight'));
        if (nk.omen >= 0 && nk.sub === 'prep') { const o = OMENS[nk.omen]; banner(`${o.icon} ${o.name}`, o.about); }
        if (s.kind === 'war' && nk.sub === 'won') banner('🏆 Victory!', 'The Crown Altar is safe.');
        if (s.kind === 'war' && nk.sub === 'lost') banner('💔 The Crown Altar fell', 'Try again in a moment...');
        if (!(s.kind === 'peace' || s.kind === 'shards') && !buildEl.hidden) buildEl.hidden = true;
      }
      if (prev && popcount(nk.shards) > popcount(prev.shards) && popcount(nk.shards) === 8) banner('👑 All eight shards!', 'The crown is whole... almost.');
      if (prev && !prev.griffins && nk.griffins) banner('🦅 The griffins are back!', touchMode ? 'Tap 🦅 to fly' : 'Press G to fly');
      drawVote(); drawRes(); drawBuild(); drawGoal(); drawOrders();
    }

    function musicFor() {
      if (!cutEl.hidden) return;
      const s = k ? stepAt(k.step) : null;
      if (!s) { playSong('peace'); return; }
      playSong(s.kind === 'war' && k!.sub !== 'won' ? 'war' : s.kind === 'feast' ? 'feast' : s.kind === 'boss' ? (k!.sub === 'fight' ? 'boss' : 'sad') : s.kind === 'march' ? 'war' : 'peace');
      view.setMood(s.kind === 'war' ? 'war' : s.kind === 'feast' ? 'feast' : s.kind === 'boss' || s.kind === 'march' ? 'boss' : 'day');
    }

    // ---------- host side ----------
    function flush() {
      if (!host) return;
      const out = host.out;
      host.out = [];
      for (const { to, m } of out) {
        if (to === -1 || to === myId) apply(m);
        if (to === -1) { for (const [id, s] of idToSend) if (id >= 0) s(m); }
        else if (to !== myId) idToSend.get(to)?.(m);
      }
    }

    onBoost('cash', () => { if (!host) return false; host.gift(); });
    async function startHosting(fresh = false) {
      leaveSession();
      host = new Host(fresh ? undefined : loadKingdom());
      myId = host.join(myName(), myHeir, { lvl, xp, gear: gearPowers(), fx: gearFx() });
      flush();
      let last = now();
      hostTimer = window.setInterval(() => {
        const t = now();
        host!.tick(Math.min(0.1, t - last));
        last = t;
        flush();
      }, 33);
      snapTimer = window.setInterval(() => {
        if (!host) return;
        const s = host.snapshot();
        apply(s);
        for (const [id, f] of idToSend) if (id >= 0) f(s, true);
      }, 66);
      saveTimer = window.setInterval(writeKingdom, 10_000);
      showGame();
      try {
        const link = await hostRoom();
        if (host === null || !alive) { link.close(); return; }
        hostLink = link;
        code = link.code;
        link.onJoin((key, sendFn) => { keyToId.set(key, -1); idToSend.set(-1000 - key, sendFn); });
        link.onMessage((key, m) => {
          if (!host) return;
          let id = keyToId.get(key) ?? -1;
          if (id < 0 && m.t === 'hi') {
            if (host.humans() >= MAX_PLAYERS) { idToSend.get(-1000 - key)?.({ t: 'full' }); return; }
            const s = idToSend.get(-1000 - key)!;
            idToSend.delete(-1000 - key);
            id = host.join(String(m.name ?? ''), Number(m.heir) || 0, m.save);
            keyToId.set(key, id);
            idToSend.set(id, s);
            s({ t: 'k', k: host.kState() });
            flush();
            return;
          }
          if (id >= 0) host.handle(id, m);
        });
        link.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key);
          idToSend.delete(-1000 - key);
          if (id !== undefined && id >= 0) { idToSend.delete(id); host?.leave(id); flush(); }
        });
        stopListing = listMe(code, myName(), () => host?.humans() ?? 1);
        partyHosted(GAME_ID, code);
        drawTeam();
      } catch (err) {
        console.warn('Eight Crowns: could not open the game to friends', err);
        toast('Playing by yourself (friends can’t join right now)');
      }
    }

    // ---------- friend side ----------
    async function startJoining(raw: string) {
      const c = cleanCode(raw);
      const link = await joinGame(c);
      if (!alive) { link.close(); return; }
      leaveSession();
      friend = link;
      code = c;
      link.onMessage((m) => apply(m));
      link.onClose(() => {
        if (friend !== link) return;
        friend = null;
        toast(autoJoinOn() ? 'The host left. Finding another game…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, heir: myHeir, save: { lvl, xp, gear: gearPowers(), fx: gearFx() } });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That game is full.'); } }, 1500);
    }

    function leaveSession() {
      writeKingdom();
      clearInterval(hostTimer); clearInterval(snapTimer); clearInterval(saveTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      others = []; es = []; pr = []; it = []; code = ''; myId = -1; clockOffset = null; k = null;
      lastStep = -1; lastSub = ''; myDead = false; flying = false;
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    // ---------- the title screen: pick your heir ----------
    const title = `<h1>EIGHT CROWNS<small>Eight heirs. One broken crown. One brother you lost.</small></h1>`;
    function heirPicker() {
      return `<div class="ec-heirs">${HEIRS.map((h, i) => `<button data-heir="${i}" class="${i === myHeir ? 'on' : ''}" style="--c:${h.color};--g:${h.glow}"><span>${h.sigil}</span><b>${esc(h.name)}</b><em>${esc(h.roleName)}</em></button>`).join('')}</div>
        <div class="ec-heir-about"></div>`;
    }
    function aboutHeir(card: HTMLElement) {
      const h = HEIRS[myHeir];
      card.querySelector('.ec-heir-about')!.innerHTML = `<b style="color:${h.glow}">${h.sigil} ${esc(h.name)}, ${esc(h.house)}</b><p>${esc(h.about)}</p><p><i>${h.special.icon} ${esc(h.special.name)}:</i> ${esc(h.special.about)}</p><p><i>${POWERS[h.role].icon} ${esc(POWERS[h.role].name)}</i> (after finding the ${esc(h.house.replace('House of the ', ''))} shard): ${esc(POWERS[h.role].about)}</p>`;
      card.querySelectorAll<HTMLElement>('[data-heir]').forEach((b) => b.classList.toggle('on', Number(b.dataset.heir) === myHeir));
    }

    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      const auto = autoJoinOn();
      const saved = loadKingdom();
      const where = saved ? stepAt(saved.step) : null;
      screen.innerHTML = `<div class="ec-card ec-lobby" style="--bg:url(${c1})">${title}
        <label class="ec-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Your heir's name"></label>
        <h3>Choose your heir</h3>
        ${heirPicker()}
        ${auto ? `<button class="ec-go" data-l="auto">⚔️ Play<small>Joins friends playing now, or starts your own kingdom</small></button>` : `<button class="ec-go" data-l="host">👑 Host a game<small>${where ? `Continue: ${esc(where.chapter)}, ${esc(where.title)}` : 'Start the story'}</small></button>
        <button class="ec-ghost" data-l="auto">Join any game</button>`}
        <div class="ec-join"><input class="ec-codein" maxlength="12" placeholder="ROOM CODE"><button data-l="code">Join</button></div>
        ${auto ? '' : '<div class="ec-online"><b>Online games</b><div class="ec-online-list">Looking…</div></div>'}
        <p class="ec-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="ec-tip">Up to 8 players, one for each heir. Friends scan your 📱 QR code or type your room code. Hold Shift when you click the game to host right away.</p>
        <button class="ec-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.ec-lobby')!;
      aboutHeir(card);
      const sayL = (t: string) => { const m = card.querySelector<HTMLElement>('.ec-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.ec-name input')!;
      nameIn.onchange = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
      let busy = false;
      const join = (c: string) => {
        if (busy || !c) return;
        busy = true; sayL('Joining…');
        startJoining(c).catch((err) => { busy = false; sayL(err instanceof Error ? err.message : 'Couldn’t join that game'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement;
        const hb = t.closest<HTMLElement>('[data-heir]');
        if (hb) { myHeir = Number(hb.dataset.heir); writeMe(); aboutHeir(card); sound('click'); return; }
        const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (busy) return;
        else if (a === 'host') { busy = true; void startHosting(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.ec-codein')!.value);
      };
      if (!auto) void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.ec-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} of 8 heirs</span></button>`).join('')
          : '<i>No kingdoms online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.ec-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ec-card" style="--bg:url(${c1})">${title}<p class="ec-spin">Looking for a kingdom to join…</p>
        <button class="ec-ghost" data-a="host-now">Start my own kingdom</button><button class="ec-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.ec-spin')!.textContent = `Joining ${g.name}’s kingdom…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Eight Crowns: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- the HUD ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawBar(); drawTeam(); drawRes();
      musicFor();
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'ec-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4200);
      setTimeout(() => t.remove(), 4800);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 4200);
    }

    function drawRes() {
      if (!k) return;
      const html = `<span title="Wood">🪵 ${k.wood}</span><span title="Stone">🪨 ${k.stone}</span><span title="Gold">🪙 ${k.gold}</span><span title="Crown shards">✨ ${popcount(k.shards)}/8</span>`;
      if (resEl.innerHTML !== html) resEl.innerHTML = html;
    }

    function drawGoal() {
      if (!k) { goalEl.innerHTML = ''; return; }
      const s = stepAt(k.step);
      const t = Math.max(0, k.endAt - hostTime());
      let line = '', extra = '', btn = '';
      const isHost = !!host;
      switch (s.kind) {
        case 'shards': line = `✨ Crown shards: <b>${k.prog} / ${k.need}</b>`; extra = 'Follow the beams of light. Beat the guards, then grab the shard.'; break;
        case 'peace':
          line = `🏗️ Built this season: <b>${k.prog} / ${k.need}</b>${k.endAt ? ' · 🔔 The bell rings!' : ''}`;
          extra = k.prog >= k.need ? 'No rush! Keep building and exploring, then ring the war bell by the altar.' : 'Gather outside the walls (attack trees and rocks). Build on the glowing plots, or improve what you have. No rush!';
          if (k.prog >= k.need && !k.endAt) btn = '<button data-a="bell">🔔 Ring the war bell</button>';
          break;
        case 'war': {
          const pct = k.altarMax ? Math.round((k.altar / k.altarMax) * 100) : 0;
          if (k.sub === 'prep') { line = k.endAt ? '⚔️ Here they come!' : '⚔️ Get ready. Ring the war bell when you are!'; if (!k.endAt) btn = '<button data-a="bell">🔔 Start the war</button>'; }
          else if (k.sub === 'wave') line = `⚔️ Wave <b>${k.wave} / ${k.waves}</b>`;
          else if (k.sub === 'rest') { line = `Wave ${k.wave} of ${k.waves} beaten! Rest, then ring the bell.`; if (!k.endAt) btn = '<button data-a="bell">🔔 Next wave</button>'; }
          else if (k.sub === 'won') line = '🏆 Victory!';
          else line = '💔 The altar fell. The army regroups...';
          const om = k.omen >= 0 ? OMENS[k.omen] : null;
          extra = `${om ? `<div>${om.icon} ${esc(om.name)}</div>` : ''}${k.broken.length ? `<div>🔨 ${k.broken.length} broken building${k.broken.length > 1 ? 's' : ''}: use ✋ next to it to fix it</div>` : ''}<div class="ec-altar"><span>👑 Crown Altar</span><div class="ec-barw"><i style="width:${pct}%"></i></div><em>${k.altar} / ${k.altarMax}</em></div>`;
          break;
        }
        case 'feast':
          if (k.sub === 'ready') { line = `🎉 ${esc(s.title)} starts in <b>${Math.ceil(t)}s</b>`; btn = '<button data-a="bell">Start now</button>'; }
          else if (k.sub === 'play') line = `🎉 ${esc(s.title)} · first to <b>${s.feast === 'catch' ? FEAST_WIN.catch : FEAST_WIN.hill}</b> wins`;
          else line = '🎉 The feast is over!';
          extra = `<div class="ec-scores">${k.scores.slice(0, 5).map(([n, v], i) => `<span>${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${esc(n)} <b>${v}</b></span>`).join('')}</div>`;
          break;
        case 'council': line = k.sub === 'vote' ? '📜 The council votes' : '📜 The council has decided.'; if (isHost && k.sub === 'vote') btn = '<button data-a="skip">Count the votes now</button>'; break;
        case 'march': line = `🏰 To the Throne of Thorns: <b>${Math.round(Math.hypot(body.x - KEEP.x, body.z - KEEP.z))} m</b> north`; break;
        case 'boss':
          if (k.sub === 'fight') { line = '👑 The Hollow King'; extra = `<div class="ec-altar ec-boss"><span>💀</span><div class="ec-barw"><i style="width:${Math.max(0, k.boss)}%"></i></div></div>`; }
          else if (k.sub === 'reveal') { line = '...'; if (isHost) btn = '<button data-a="skip">Continue</button>'; }
          else { line = '👑 Decide Cael\'s fate'; if (isHost) btn = '<button data-a="skip">Count the votes now</button>'; }
          break;
        case 'ending': line = k.ending === 'heal' ? '💛 Cael came home. The End.' : '👑 The crown is whole. The End.'; extra = 'The kingdom lives on. Keep building and exploring!'; if (isHost) btn = '<button data-a="skip">▶ Keep playing: endless seasons</button>'; break;
      }
      const html = `<small>${esc(s.chapter)} · ${esc(s.title)}</small><div>${line}</div>${extra ? `<div class="ec-extra">${extra}</div>` : ''}${btn}`;
      if (goalEl.innerHTML !== html) goalEl.innerHTML = html;
    }

    function drawBar() {
      const h = HEIRS[myHeir];
      const html = `<div class="ec-slot"><b>${touchMode ? '⚔️' : 'Click'}</b><span>${RANGED_ROLES.has(h.role) ? '✨' : '⚔️'}</span><small>Attack</small></div>
        <div class="ec-slot ec-spslot"><b>Q</b><span>${h.special.icon}</span><small>${esc(h.special.name)}</small><i></i></div>
        <div class="ec-slot ec-crslot ${crown >= 100 ? 'full' : ''}"><u style="height:${Math.max(0, crown)}%"></u><b>R</b><span>${crown < 0 ? '🔒' : POWERS[h.role].icon}</span><small>${crown < 0 ? 'Find your shard' : esc(POWERS[h.role].name)}</small></div>
        <div class="ec-slot"><b>E</b><span>✋</span><small>Gather / use</small></div>
        ${k?.griffins ? `<div class="ec-slot"><b>G</b><span>🦅</span><small>${flying ? 'Land' : 'Fly'}</small></div>` : ''}`;
      if (barEl.innerHTML !== html) barEl.innerHTML = html;
      $<HTMLButtonElement>('.ec-tsp').textContent = h.special.icon;
      crownBtn.textContent = POWERS[h.role].icon;
      crownBtn.hidden = crown < 0;
      crownBtn.classList.toggle('full', crown >= 100);
      crownBtn.style.setProperty('--p', `${Math.max(0, crown)}%`);
    }

    // ---------- loot ----------
    let lootTimer = 0;
    function gotLoot(g: Gear) {
      const cur = gear[g.slot];
      // a legendary effect is worth a bit less power
      const worth = (x: Gear) => x.power * (x.fx ? 1.3 : 1);
      const better = !cur || worth(g) > worth(cur);
      if (better) {
        gear[g.slot] = g;
        wear();
        writeMe();
        recordStat(GAME_ID, 'Loot found');
        if (g.rarity === 2) recordStat(GAME_ID, 'Unique loot found');
        if (g.rarity === 3) recordStat(GAME_ID, 'Legendary loot found');
      } else { wear(); }
      sound(g.rarity ? 'shard' : 'catch');
      lootEl.style.setProperty('--r', RARITY_COLORS[g.rarity]);
      lootEl.innerHTML = `<small>${SLOT_ICONS[g.slot]} ${RARITY_NAMES[g.rarity]} ${SLOT_NAMES[g.slot].toLowerCase()} · Power ${g.power}</small>
        <b>${esc(g.name)}</b><span>${esc(describe(g))}</span>
        <em>${better ? (cur ? `✅ Equipped! (was ${cur.power})` : '✅ Equipped!') : `Your ${esc(cur!.name)} (${cur!.power}) is better, so you kept it.`}</em>`;
      if (g.rarity === 3) banner('💎 Legendary!', g.name);
      lootEl.hidden = false;
      lootEl.classList.remove('pop'); void lootEl.offsetWidth; lootEl.classList.add('pop');
      clearTimeout(lootTimer);
      lootTimer = window.setTimeout(() => { lootEl.hidden = true; }, 4200);
      drawGear();
    }
    function drawGear() {
      const html = gear.map((g, i) => g
        ? `<div style="--r:${RARITY_COLORS[g.rarity]}" title="${esc(g.name)}: ${esc(describe(g))}"><span>${SLOT_ICONS[i]}</span><b>${g.power}</b></div>`
        : `<div class="none" title="No ${SLOT_NAMES[i].toLowerCase()} yet: beat enemies for loot"><span>${SLOT_ICONS[i]}</span><b>-</b></div>`).join('');
      if (gearEl.innerHTML !== html) gearEl.innerHTML = html;
    }
    drawGear();

    function drawMe() {
      const h = HEIRS[myHeir];
      const need = xpNeed(lvl);
      const html = `<div class="ec-face" style="--c:${h.color};--g:${h.glow}">${h.sigil}</div>
        <div class="ec-mebox"><b>${esc(h.name)} <small>${esc(h.roleName)} · Lv ${lvl}${buffed ? ' · 🎵' : ''}</small></b>
        <div class="ec-hp ${myHp < myMax * 0.3 ? 'low' : ''}"><i style="width:${Math.max(0, (myHp / myMax) * 100)}%"></i><span>❤️ ${myHp} / ${myMax}</span></div>
        <div class="ec-xp"><i style="width:${lvl >= MAX_LVL ? 100 : Math.min(100, (xp / need) * 100)}%"></i></div></div>`;
      if (meEl.innerHTML !== html) meEl.innerHTML = html;
      const spLeft = Math.max(0, spUntil - now());
      const sp = barEl.querySelector<HTMLElement>('.ec-spslot');
      drawBar();
      if (sp) { sp.classList.toggle('cool', spLeft > 0); sp.querySelector('i')!.textContent = spLeft > 0 ? `${Math.ceil(spLeft)}` : ''; }
      $('.ec-tsp').classList.toggle('cool', spLeft > 0);
      $('.ec-tfly').hidden = !k?.griffins;
    }

    function drawTeam() {
      const dead = new Set<number>(), hp = new Map<number, number>();
      for (let i = 0; i < others.length; i += PS) { if (others[i + 10]) dead.add(others[i]); hp.set(others[i], others[i + 7] / Math.max(1, others[i + 8])); }
      const html = [...roster].map(([id, r]) => `<div class="${dead.has(id) ? 'dead' : ''}" style="--g:${HEIRS[r.heir].glow}"><span>${HEIRS[r.heir].sigil}</span>${esc(r.name)}${id === myId ? ' (you)' : ''} <small>Lv ${r.lvl}</small><i style="width:${Math.round((hp.get(id) ?? 1) * 100)}%"></i></div>`).join('')
        + (code ? `<div class="ec-code-tag">${host ? 'Room' : 'Room'} <b>${esc(code)}</b> · ${roster.size}/8</div>` : host ? '<div class="ec-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    function drawMap() {
      const W = 180, sc = W / (WORLD_R * 2.1);
      const X = (x: number) => W / 2 + x * sc, Y = (z: number) => W / 2 + z * sc;
      map.clearRect(0, 0, W, W);
      map.save();
      map.beginPath(); map.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); map.clip();
      map.fillStyle = '#3e6a34'; map.fillRect(0, 0, W, W);
      map.fillStyle = '#6a6a60'; map.fillRect(X(-28), Y(-130), 56 * sc, 90 * sc);
      map.fillStyle = '#2a2030'; map.beginPath(); map.arc(X(KEEP.x), Y(KEEP.z), 28 * sc, 0, 7); map.fill();
      map.strokeStyle = '#d8d0b8'; map.lineWidth = 2; map.beginPath(); map.arc(X(0), Y(0), TOWN_R * sc, 0, 7); map.stroke();
      map.fillStyle = '#c8bca4'; map.beginPath(); map.arc(X(0), Y(0), 9 * sc, 0, 7); map.fill();
      if (k) {
        for (const p of PLOTS) if (k.plots[p.id] >= 0) { map.fillStyle = '#e8d8b0'; map.fillRect(X(p.x) - 2, Y(p.z) - 2, 4, 4); }
        for (const s of SHARDS) {
          if (k.shards & (1 << s.heir)) continue;
          const t = performance.now() / 300;
          map.fillStyle = HEIRS[s.heir].glow;
          map.beginPath(); map.moveTo(X(s.x), Y(s.z) - 5 - Math.sin(t) ); map.lineTo(X(s.x) + 4, Y(s.z)); map.lineTo(X(s.x), Y(s.z) + 5); map.lineTo(X(s.x) - 4, Y(s.z)); map.fill();
        }
      }
      for (let i = 0; i < es.length; i += ES) {
        const kind = es[i + 1];
        map.fillStyle = kind >= 10 ? '#7aff8a' : kind === EK.golem || (kind >= EK.knight && kind !== EK.wraith && kind !== EK.drummer) ? '#ff3030' : '#ff8a8a';
        const r = kind === EK.golem || kind === EK.king ? 2.6 : 1.6;
        map.beginPath(); map.arc(X(es[i + 2] / 100), Y(es[i + 4] / 100), r, 0, 7); map.fill();
      }
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId) continue;
        map.fillStyle = HEIRS[others[i + 1]].glow;
        map.beginPath(); map.arc(X(others[i + 2] / 100), Y(others[i + 4] / 100), 3, 0, 7); map.fill();
      }
      // you: an arrow
      map.translate(X(body.x), Y(body.z));
      map.rotate(-yaw + Math.PI);
      map.fillStyle = '#ffffff'; map.strokeStyle = '#000'; map.lineWidth = 1;
      map.beginPath(); map.moveTo(0, -6); map.lineTo(4.5, 5); map.lineTo(0, 2.5); map.lineTo(-4.5, 5); map.closePath(); map.fill(); map.stroke();
      map.restore();
      map.strokeStyle = 'rgba(255,240,200,.8)'; map.lineWidth = 2; map.beginPath(); map.arc(W / 2, W / 2, W / 2 - 2, 0, 7); map.stroke();
      map.fillStyle = '#fff'; map.font = 'bold 11px sans-serif'; map.textAlign = 'center'; map.fillText('N', W / 2, 13);
    }

    // ---------- building ----------
    let buildPlot = -1;
    function nearPlot() {
      let best = -1, bd = 4.8;
      for (const p of PLOTS) { const d = Math.hypot(p.x - body.x, p.z - body.z); if (d < bd) { bd = d; best = p.id; } }
      return best;
    }
    function openBuild(plot: number) {
      buildPlot = plot;
      buildEl.hidden = false;
      document.exitPointerLock?.();
      drawBuild();
    }
    let buildFor = -1;
    const costText = (c: { wood: number; stone: number; gold: number }) => [c.wood && `🪵${c.wood}`, c.stone && `🪨${c.stone}`, c.gold && `🪙${c.gold}`].filter(Boolean).join(' ');
    /** Improving a building that's already there. */
    function drawUpgrade() {
      const p = PLOTS[buildPlot], kind = k!.plots[buildPlot], lv = k!.lv[buildPlot] ?? 0, b = BUILDINGS[kind], g = GROW[kind];
      const key = `up${buildPlot}/${lv}`;
      if (buildEl.dataset.key !== key || !buildEl.querySelector('.ec-upcard')) {
        buildEl.dataset.key = key; buildFor = -1;
        const c = costText(upCost(kind, lv, k!.off));
        buildEl.innerHTML = `<div class="ec-card ec-buildcard ec-upcard"><h2>${b.icon} ${esc(lv >= 2 ? g.crests[lv - 2].name : b.name)} <span class="ec-stars">${'★'.repeat(tier(lv) + 1)}${'☆'.repeat(2 - tier(lv))}</span> <span class="ec-cash"></span></h2>
          <p class="ec-small">In ${esc(HEIRS[p.heir].name)}'s district. ${esc(b.about)}</p>
          ${lv >= 2 ? `<p>${g.crests[lv - 2].icon} ${esc(g.crests[lv - 2].about)}</p><p class="ec-small">This building is as good as it gets!</p>`
            : `<div class="ec-items">${lv === 0 ? `<button data-up="0"><span class="ec-ic">⬆️</span><b>Improve it</b><small>${esc(g.up)}</small><i>${c}</i></button>`
              : g.crests.map((x, i) => `<button data-up="${i}"><span class="ec-ic">${x.icon}</span><b>${esc(x.name)}</b><small>${esc(x.about)}</small><i>${c}</i></button>`).join('')}</div>${lv === 0 ? `<p class="ec-small">After that, pick one crest: ${g.crests.map((x) => `${x.icon} ${esc(x.name)}`).join(' or ')}.</p>` : '<p class="ec-small">Pick one. It stays for good!</p>'}`}
          <button class="ec-go" data-a="close-build">Done</button></div>`;
      }
      const c = upCost(kind, lv, k!.off);
      buildEl.querySelector('.ec-cash')!.textContent = `🪵 ${k!.wood} · 🪨 ${k!.stone} · 🪙 ${k!.gold}`;
      buildEl.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((x) => { x.disabled = k!.wood < c.wood || k!.stone < c.stone || k!.gold < c.gold; });
    }

    // ---------- the war table: what the scouts see, and orders to buy ----------
    let ordersKey = '';
    function drawOrders() {
      const s = k ? stepAt(k.step) : null;
      const show = !!k && s?.kind === 'war' && (k.sub === 'prep' || k.sub === 'rest') && !k.endAt;
      ordersEl.hidden = !show;
      if (!show || !k) { ordersKey = ''; return; }
      const W = (s!.war ?? 1) + loopWar(k.step);
      const key = JSON.stringify([k.orders, k.act, k.next, k.lane, Math.min(k.gold, 400), k.off]);
      if (key === ordersKey) return;
      ordersKey = key;
      const seen: string[] = [];
      for (let i = 0; i + 1 < k.next.length; i += 2) seen.push(`<span title="${esc(DEFS[k.next[i]]?.name ?? '')}">${FOE_ICONS[k.next[i]] ?? '❔'}${k.next[i + 1]}</span>`);
      const l = LANES[k.lane];
      ordersEl.innerHTML = `<b>🔭 Next wave ${l.icon} ${l.name} gate</b><div class="ec-seen">${seen.join('')}</div>
        ${k.act.length ? `<small>Active: ${k.act.map((i) => `${ORDERS[i].icon} ${esc(ORDERS[i].name)}`).join(', ')}</small>` : ''}
        ${k.orders.map((i) => { const c = orderCost(i, W, k!.off); return `<button data-order="${i}" ${k!.gold < c ? 'disabled' : ''}><span>${ORDERS[i].icon}</span><b>${esc(ORDERS[i].name)}<small>${esc(ORDERS[i].about)}</small></b><i>🪙${c}</i></button>`; }).join('')}`;
    }
    function drawBuild() {
      if (buildEl.hidden || !k || buildPlot < 0) return;
      const p = PLOTS[buildPlot], h = HEIRS[p.heir];
      if (k.plots[buildPlot] >= 0) { drawUpgrade(); return; }
      buildEl.dataset.key = '';
      const off = k.off ?? 1, price = (b: typeof BUILDINGS[number]) => ({ wood: Math.ceil(b.cost.wood * off), stone: Math.ceil(b.cost.stone * off), gold: Math.ceil(b.cost.gold * off) });
      const can = (b: typeof BUILDINGS[number]) => { const c = price(b); return k!.wood >= c.wood && k!.stone >= c.stone && k!.gold >= c.gold; };
      const cost = (b: typeof BUILDINGS[number]) => costText(price(b));
      if (buildFor !== buildPlot || !buildEl.querySelector('.ec-buildcard')) {
        buildFor = buildPlot;
        buildEl.innerHTML = `<div class="ec-card ec-buildcard"><h2>🏗️ Build in ${esc(h.name)}'s district <span class="ec-cash"></span></h2>
          <div class="ec-items">${BUILDINGS.map((b, i) => `<button data-build="${i}"><span class="ec-ic">${b.icon}</span><b>${esc(b.name)} <small class="ec-have"></small></b><small>${esc(b.about)}</small><i>${cost(b)}</i></button>`).join('')}</div>
          <p class="ec-small">Wood, stone and gold are shared by the whole kingdom. Get more outside the walls: walk up to trees, rocks and gold and press E (or hit them).</p>
          <button class="ec-go" data-a="close-build">Done</button></div>`;
      }
      // update in place, so a click never lands on a button that was just replaced
      buildEl.querySelector('.ec-cash')!.textContent = `🪵 ${k.wood} · 🪨 ${k.stone} · 🪙 ${k.gold}`;
      buildEl.querySelectorAll<HTMLButtonElement>('[data-build]').forEach((btn) => {
        const i = Number(btn.dataset.build), b = BUILDINGS[i];
        btn.disabled = !can(b);
        const have = k!.plots.filter((v) => v === i).length;
        btn.querySelector('.ec-have')!.textContent = have ? `(${have})` : '';
      });
    }

    // ---------- votes ----------
    let voteKey = '';
    function drawVote() {
      if (!k?.vote || (k.sub !== 'vote' && k.sub !== 'choice') || !cutEl.hidden) { voteEl.hidden = true; voteKey = ''; return; }
      const v = k.vote;
      voteEl.hidden = false;
      const key = `${k.step}/${k.sub}`;
      if (voteKey !== key) {
        voteKey = key;
        const opt = (i: number, o: [string, string]) => `<button data-vote="${i}"><b>${esc(o[0])}</b><small>${esc(o[1])}</small><em></em></button>`;
        voteEl.innerHTML = `<div class="ec-card ec-votecard ${k.sub === 'choice' ? 'sad' : ''}"><h2>${k.sub === 'choice' ? '👑' : '📜'} ${esc(v.q)}</h2>
          <div class="ec-opts">${opt(0, v.a)}${opt(1, v.b)}</div>
          <p class="ec-small"><span class="ec-vmsg"></span></p></div>`;
      }
      voteEl.querySelectorAll<HTMLElement>('[data-vote]').forEach((b) => {
        const i = Number(b.dataset.vote);
        b.classList.toggle('on', myVote === i);
        b.querySelector('em')!.textContent = `${v.n[i]} vote${v.n[i] === 1 ? '' : 's'}`;
      });
      voteEl.querySelector('.ec-vmsg')!.textContent = myVote >= 0 ? 'You voted. Waiting for the others…' : `Every heir gets one vote${touchMode ? '' : ' (or press 1 or 2)'}.`;
    }

    // ---------- invite, menu, story log ----------
    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?crowns=${code}#eight-crowns`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="ec-card"><h2>Join my kingdom!</h2><img class="ec-qr" alt="QR code"><p>Scan it with a phone or tablet, or open Eight Crowns and type the room code:</p><b class="ec-code">${esc(code)}</b><p class="ec-small">${roster.size} of 8 heirs are here.</p><button class="ec-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ec-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.ec-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      const free = k?.free ?? [];
      menuEl.innerHTML = `<div class="ec-card"><h2>👑 Eight Crowns</h2>
        <label class="ec-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ec-go" data-a="close-menu">Keep playing</button>
        <button class="ec-ghost" data-a="invite">📱 Invite friends</button>
        ${free.length ? `<div class="ec-swap"><b>Switch heir</b>${free.map((i) => `<button data-swap="${i}" title="${esc(HEIRS[i].roleName)}" style="--g:${HEIRS[i].glow}">${HEIRS[i].sigil} ${esc(HEIRS[i].name)}</button>`).join('')}</div>` : ''}
        <button class="ec-ghost" data-a="music">${musicEnabled() ? '🔊 Music on' : '🔇 Music off'}</button>
        ${friend ? '<button class="ec-ghost" data-a="host-own">Start my own kingdom</button>' : '<button class="ec-ghost" data-a="find">Look for another game</button>'}
        ${host ? '<button class="ec-ghost" data-a="restart">↺ Start the story over</button>' : ''}
        ${autoJoinOn() ? '' : '<button class="ec-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="ec-join"><input class="ec-codein" maxlength="12" placeholder="ROOM CODE"><button data-a="join-code">Join</button></div>
        <button class="ec-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.ec-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    function showLog() {
      logEl.hidden = false;
      document.exitPointerLock?.();
      const s = k ? stepAt(k.step) : null;
      const decreeText = (k?.decrees ?? []).map((d, i) => `<li>📜 ${esc((d ? DECREES[i].b : DECREES[i].a)[0])}</li>`).join('');
      logEl.innerHTML = `<div class="ec-card ec-logcard"><h2>📜 The Story So Far</h2>
        ${s ? `<p><b>${esc(s.chapter)}: ${esc(s.title)}</b></p><p>${esc(s.goal)}</p>` : ''}
        <h3>Crown shards</h3><div class="ec-shards">${SHARDS.map((sh) => `<span class="${k && k.shards & (1 << sh.heir) ? 'got' : ''}" style="--g:${HEIRS[sh.heir].glow}">${HEIRS[sh.heir].sigil}</span>`).join('')}</div>
        ${decreeText ? `<h3>The council decided</h3><ul>${decreeText}</ul>` : ''}
        <h3>How to play</h3>
        <ul class="ec-small"><li>${touchMode ? 'Left side moves, drag up and down on the right to zoom, 🌀 rolls' : 'WASD to move, the mouse aims, Space rolls (nothing can hurt you mid-roll), Shift runs, the mouse wheel zooms'}</li>
        <li>Attack: ${touchMode ? '⚔️' : 'click (hold to keep going)'}. Special: ${touchMode ? 'the big button' : 'Q'}. Gather and use: ${touchMode ? '✋' : 'E'}. Fly on a griffin: ${touchMode ? '🦅' : 'G'}</li>
        <li>Beat enemies for 🎁 loot: weapons, armor and charms. Better ones are worn right away. Golems, camps and feast wins drop the good stuff.</li>
        <li>Improve a building by using it again in peace seasons. At level 3 it gets one of two crests.</li>
        <li>Bring home your own house's shard to unlock your 👑 Crown Power (${touchMode ? 'the glowing button' : 'R'}). Fighting fills it up.</li>
        <li>Between waves, the scouts show what's coming and from which gate. Spend gold on orders to get ready. Rams break buildings: use ✋ next to one to fix it.</li>
        <li>Nothing runs on a clock: ring the 🔔 war bell by the altar when you're ready for a war or the next wave.</li>
        <li>Talk to Old Maren by the Crown Altar (E) to hear what to do next.</li></ul>
        <button class="ec-ghost" data-a="replay-intro">▶ Watch the beginning again</button>
        <button class="ec-go" data-a="close-log">Close</button></div>`;
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-build],[data-vote],[data-swap],[data-up],[data-order]');
      if (!b) return;
      if (b.dataset.build !== undefined) { send({ t: 'build', plot: buildPlot, kind: Number(b.dataset.build) }); buildEl.hidden = true; return; }
      if (b.dataset.up !== undefined) { send({ t: 'up', plot: buildPlot, crest: Number(b.dataset.up) }); return; }
      if (b.dataset.order !== undefined) { send({ t: 'order', i: Number(b.dataset.order) }); return; }
      if (b.dataset.vote !== undefined) { myVote = Number(b.dataset.vote); send({ t: 'vote', opt: myVote }); sound('click'); drawVote(); return; }
      if (b.dataset.swap !== undefined) { send({ t: 'heir', heir: Number(b.dataset.swap) }); menuEl.hidden = true; return; }
      const a = b.dataset.a;
      if (a === 'cut-next') { slideAt++; sound('click'); showSlide(); }
      else if (a === 'cut-skip') { slideAt = slides.length; showSlide(); }
      else if (a === 'story') showLog();
      else if (a === 'close-log') logEl.hidden = true;
      else if (a === 'replay-intro') { logEl.hidden = true; cutscene(INTRO, undefined, 'peace'); }
      else if (a === 'close-build') buildEl.hidden = true;
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'skip') send({ t: 'skip' });
      else if (a === 'bell') { send({ t: 'bell' }); view.ringBell(); }
      else if (a === 'music') { setMusic(!musicEnabled()); if (!musicEnabled()) stopMusic(); else musicFor(); showMenu(); }
      else if (a === 'restart') { menuEl.hidden = true; host?.restartStory(); flush(); }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.ec-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !buildEl.hidden || !inviteEl.hidden || !menuEl.hidden || !logEl.hidden || !cutEl.hidden || !voteEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const key = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(key); return; }
      if (!cutEl.hidden) {
        if (key === 'enter' || key === ' ' || key === 'arrowright') { slideAt++; showSlide(); e.preventDefault(); }
        else if (key === 'escape') { slideAt = slides.length; showSlide(); }
        return;
      }
      if (hud.hidden) return;
      if (key === 'escape') {
        if (!buildEl.hidden) buildEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!logEl.hidden) logEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      if (key === 'tab') { e.preventDefault(); if (logEl.hidden) showLog(); else logEl.hidden = true; return; }
      if (key === 'enter' && !sayEl.hidden) { nextLine(); return; }
      if (!voteEl.hidden && (key === '1' || key === '2')) { myVote = Number(key) - 1; send({ t: 'vote', opt: myVote }); drawVote(); return; }
      keys.add(key);
      if (key === ' ') roll();
      else if (key === 'q') special();
      else if (key === 'r') crownPower();
      else if (key === 'e') use();
      else if (key === 'g') toggleFly();
      else if (key === 'f') attack();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (e.button === 0) atkHeld = true;
      if (e.button === 2) special();
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    // top-down: the heir faces wherever the mouse points
    const onMouse = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouseY = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { zoom = Math.max(9, Math.min(28, zoom + Math.sign(e.deltaY) * 1.5)); e.preventDefault(); }, { passive: false });

    const stickEl = $('.ec-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0;
    canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.4 && stickId < 0) { stickId = t.identifier; sx0 = t.clientX; sy0 = t.clientY; stickEl.style.left = `${sx0 - 50}px`; stickEl.style.top = `${sy0 - 50}px`; stickEl.classList.add('on'); }
        else if (lookId < 0) { lookId = t.identifier; lx0 = t.clientX; ly0 = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          const dx = t.clientX - sx0, dy = t.clientY - sy0, l = Math.hypot(dx, dy), m = Math.min(1, l / 45);
          stickX = l ? (dx / l) * m : 0; stickY = l ? (dy / l) * m : 0;
          knob.style.transform = `translate(${stickX * 35}px, ${stickY * 35}px)`;
        } else if (t.identifier === lookId) {
          // drag up and down on the right to zoom
          zoom = Math.max(9, Math.min(28, zoom + (t.clientY - ly0) * 0.05));
          lx0 = t.clientX; ly0 = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) { stickId = -1; stickX = stickY = 0; knob.style.transform = ''; stickEl.classList.remove('on'); }
        if (t.identifier === lookId) lookId = -1;
      }
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
    const hold = (sel: string, on: (v: boolean) => void) => {
      const b = $(sel);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); on(true); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); on(false); }, { passive: false });
    };
    hold('.ec-tatk', (v) => { atkHeld = v; });
    hold('.ec-tjump', (v) => { if (v) roll(); });
    hold('.ec-tsp', (v) => { if (v) special(); });
    hold('.ec-tcrown', (v) => { if (v) crownPower(); });
    hold('.ec-tuse', (v) => { if (v) use(); });
    hold('.ec-tfly', (v) => { if (v) toggleFly(); });

    // ---------- actions ----------
    function attack() {
      const t = now();
      if (t < cdUntil || myDead || myId < 0 || !k) return;
      const h = HEIRS[myHeir];
      cdUntil = t + h.atk.cd;
      const ox = body.x, oy = body.y + 1.4 + (flying ? 0.7 : 0), oz = body.z;
      let dx = Math.sin(yaw), dy = 0, dz = Math.cos(yaw);
      if (h.atk.kind !== 'melee') {
        const p = aimAt(h.atk.reach);
        dx = p.x - ox; dz = p.z - oz;
        const flat = Math.hypot(dx, dz) || 1;
        dy = Math.max(-0.5, Math.min(0.5, (p.y - oy) / flat)) * flat;
      }
      sound(h.atk.kind === 'melee' ? 'swing' : h.atk.kind === 'arrow' ? 'bow' : h.atk.kind === 'note' ? 'note' : 'magic');
      send({ t: 'atk', ox, oy, oz, dx, dy, dz });
    }

    function special() {
      const t = now();
      if (t < spUntil || myDead || myId < 0 || !k) return;
      const s = stepAt(k.step);
      if (s.kind === 'feast' || s.kind === 'council') { toast('No specials during the feast!'); return; }
      const h = HEIRS[myHeir];
      const swift = k.plots.some((v, i) => v === BK.roost && k!.lv[i] === 3 && !k!.broken.includes(i));
      spUntil = t + h.special.cd * charmMul(gear[2]?.power ?? 0) * (swift ? 0.85 : 1);
      const p = aimAt(18);
      send({ t: 'sp', dx: Math.sin(yaw), dz: Math.cos(yaw), tx: p.x, ty: p.y, tz: p.z });
    }

    /** R or the glowing button: your heir's big power, once their shard is home and the crown has filled up. */
    function crownPower() {
      if (myDead || myId < 0 || !k) return;
      if (crown < 0) { toast(`Find the ${SHARDS.find((s) => s.heir === myHeir)?.name ?? 'shard'} to unlock your Crown Power.`); return; }
      if (crown < 100) return;
      const p = aimAt(18);
      send({ t: 'crown', tx: p.x, tz: p.z });
      crownTold = false;
      recordStat(GAME_ID, 'Crown Powers used');
    }

    /** Where attacks go: the mouse on a computer, the closest enemy in front on a phone. */
    function aimAt(reach: number) {
      if (!touchMode) return aim.clone();
      const e = view.nearestFoe(body.x, body.z, Math.sin(yaw), Math.cos(yaw), reach);
      if (e) { yaw = Math.atan2(e.x - body.x, e.z - body.z); return e; }
      return new THREE.Vector3(body.x + Math.sin(yaw) * reach * 0.7, body.y + 1.2, body.z + Math.cos(yaw) * reach * 0.7);
    }

    /** Space or 🌀: a quick roll. Nothing can hurt you while you roll. */
    function roll() {
      const t = now();
      if (t < rollCd || myDead || myId < 0 || flying || popOpen()) return;
      rollCd = t + 0.9; rolling = t + 0.32;
      let dx = 0, dz = 0;
      if (keys.has('w') || keys.has('arrowup')) dz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dz += 1;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (stickId >= 0) { dx = stickX; dz = stickY; }
      if (!dx && !dz) { dx = Math.sin(yaw); dz = Math.cos(yaw); }
      const l = Math.hypot(dx, dz);
      dash = { dx: dx / l, dz: dz / l, speed: 21, until: t + 0.32 };
      send({ t: 'roll' });
      sound('dash');
    }

    function use() {
      if (myDead || myId < 0 || !k) return;
      // talk to Maren
      if (Math.hypot(body.x - MAREN.x, body.z - MAREN.z) < 3.5) { const s = stepAt(k.step); say(s.lines.length ? [...s.lines, ['Old Maren', s.goal]] : [['Old Maren', s.goal]]); return; }
      if (Math.hypot(body.x - BELL.x, body.z - BELL.z) < 3.5) { send({ t: 'bell' }); view.ringBell(); sound('horn'); return; }
      const s = stepAt(k.step);
      const plot = nearPlot();
      if (plot >= 0 && k.plots[plot] < 0) {
        if (s.kind === 'war' || s.kind === 'feast' || s.kind === 'boss') { toast('You can build in peace seasons and while hunting shards.'); return; }
        openBuild(plot); return;
      }
      if (plot >= 0 && !k.broken.includes(plot) && s.kind !== 'war' && s.kind !== 'feast' && s.kind !== 'boss') { openBuild(plot); return; }
      send({ t: 'use' });
    }

    function toggleFly() {
      if (!k?.griffins || myDead) return;
      flying = !flying;
      if (flying) { body.vy = 0; body.y += 1.5; sound('flap'); }
      drawBar();
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, lastMap = 0, lastFlap = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      if (!hud.hidden && myId >= 0) {
        const blocked = popOpen();
        const h = HEIRS[myHeir];
        // top-down: W is always up the screen (north), whichever way the heir faces
        let mx = 0, mz = 0, climb = 0;
        if (!blocked && !myDead) {
          if (keys.has('w') || keys.has('arrowup')) mz -= 1;
          if (keys.has('s') || keys.has('arrowdown')) mz += 1;
          if (keys.has('d') || keys.has('arrowright')) mx += 1;
          if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
          if (stickId >= 0) { mx = stickX; mz = stickY; }
        }
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        if (!touchMode) {
          aim = view.groundPoint(mouseX, mouseY, body.y + 1.1);
          if (Math.hypot(aim.x - body.x, aim.z - body.z) > 0.4) yaw = Math.atan2(aim.x - body.x, aim.z - body.z);
          view.showReticle(blocked || myDead ? null : aim);
        } else if (ml > 0.15 && !atkHeld) yaw = Math.atan2(mx, mz);
        if (flying) climb = (heightAt(body.x, body.z) + 7 - body.y) * 3 || 0.0001;
        const sprint = keys.has('shift') && ml > 0 && !flying;
        let speed = flying ? 16 : h.speed * (sprint ? 1.35 : 1);
        if (dash && t < dash.until) { mx = dash.dx; mz = dash.dz; speed = dash.speed; } else dash = null;
        if (!myDead) {
          step(body, mx, mz, false, speed, dt, k?.plots, flying ? climb : 0);
          if (kbx || kbz) {
            step(body, kbx / 10, kbz / 10, false, 10, dt, k?.plots, 0);
            kbx *= Math.pow(0.02, dt); kbz *= Math.pow(0.02, dt);
            if (Math.abs(kbx) + Math.abs(kbz) < 0.3) kbx = kbz = 0;
          }
          if (flying && t - lastFlap > 0.6) { lastFlap = t; sound('flap'); }
        }
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, fly: flying ? 1 : 0 }, true);
        }
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          const heir = others[i + 1];
          list.push({
            id, me: false, name: r?.name ?? HEIRS[heir].name, heir, lvl: r?.lvl ?? 1, x: others[i + 2] / 100, y: others[i + 3] / 100, z: others[i + 4] / 100, yaw: others[i + 5] / 100, pitch: others[i + 6] / 100,
            hp: others[i + 7], max: others[i + 8], swing: others[i + 9], dead: !!others[i + 10], fly: !!others[i + 11], sp: others[i + 12], buff: !!(others[i + 13] & 1), ranged: RANGED_ROLES.has(HEIRS[heir].role),
          });
        }
        let mySwing = 0;
        for (let i = 0; i < others.length; i += PS) if (others[i] === myId) mySwing = others[i + 9];
        list.push({ id: myId, me: true, name: myName(), heir: myHeir, lvl, x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, max: myMax, swing: mySwing, dead: myDead, fly: flying, sp: 0, buff: buffed, ranged: RANGED_ROLES.has(h.role) });
        view.setPeople(list, dt);
        view.setEnts(es, dt);
        view.setProjectiles(pr);
        view.setItems(it);
        // cutscene camera: look at the Hollow King when he is unmasked
        let look: THREE.Vector3 | undefined;
        if (k && stepAt(k.step).kind === 'boss' && k.sub !== 'fight') { const p = view.entPos(EK.king); if (p) { p.y += 2.6; look = p; } }
        view.cutaway(body.x, body.z, !look);
        view.frame(dt, { x: body.x, y: body.y + (flying ? 0.7 : 0), z: body.z, yaw, pitch, dist: 6, look, top: zoom + (flying ? 6 : 0) });
        // the HUD
        if (t - lastHud > 0.2) { lastHud = t; drawGear(); drawGoal(); drawTeam(); drawMe(); drawRes(); drawVote(); prompt(); }
        if (t - lastMap > 0.1) { lastMap = t; drawMap(); }
        koEl.hidden = !myDead;
        if (myDead) koEl.textContent = `Knocked out! Back in ${Math.max(1, Math.ceil(deadUntil - t))}…`;
      } else {
        view.setEnts([], dt);
        const a = t * 0.05;
        view.frame(dt, { x: Math.sin(a) * 30, y: 6, z: Math.cos(a) * 30, yaw: a + Math.PI, pitch: -0.08, dist: 10, look: new THREE.Vector3(0, 4, 0) });
      }
    }
    raf = requestAnimationFrame(frame);
    // testing on a computer: window.__ec in the console (only in dev)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ec = {
      host: () => host, k: () => k, body: () => body,
      tp: (x: number, z: number) => { body = { x, y: heightAt(x, z) + 0.1, z, vy: 0, ground: false }; },
      look: (y: number, p = -0.12) => { yaw = y; pitch = p; },
      crown: () => { const p = host?.players.get(myId); if (p && host) { host.k.shards = 255; p.crown = 100; } },
      rich: () => { if (host) { host.k.wood += 999; host.k.stone += 999; host.k.gold += 999; } },
      step: (i: number) => { if (host) { (host as unknown as { enterStep: (n: number) => void }).enterStep(i); flush(); } },
    };

    function prompt() {
      if (!k || myDead || popOpen()) { promptEl.hidden = true; return; }
      let text = '';
      const key = touchMode ? '✋' : 'E';
      if (Math.hypot(body.x - MAREN.x, body.z - MAREN.z) < 3.5) text = `${key}: Talk to Old Maren`;
      else if (Math.hypot(body.x - BELL.x, body.z - BELL.z) < 3.5) text = `${key}: Ring the war bell`;
      else {
        const plot = nearPlot();
        if (plot >= 0 && k.plots[plot] < 0) text = `${key}: Build in ${HEIRS[PLOTS[plot].heir].name}'s district`;
        else if (plot >= 0 && k.broken.includes(plot)) text = `${key}: Fix the ${BUILDINGS[k.plots[plot]].name} (keep tapping)`;
        else if (plot >= 0 && !['war', 'feast', 'boss'].includes(stepAt(k.step).kind)) text = `${key}: ${tier(k.lv[plot] ?? 0) < 2 ? 'Improve' : 'Look at'} the ${BUILDINGS[k.plots[plot]].name}`;
        else {
          for (const s of SHARDS) if (!(k.shards & (1 << s.heir)) && Math.hypot(body.x - s.x, body.z - s.z) < 14) text = (k.camps >> 8) & (1 << s.heir) ? `✨ The ${s.name}! Walk into it` : `Beat the Thornlings guarding the ${s.name}`;
          if (!text) {
            const down = new Set(k.down);
            for (const n of NODES) if (!down.has(n.id) && Math.hypot(n.x - body.x, n.z - body.z) < 3.4 + NODE_INFO[n.kind].r) { text = `${key}: Gather ${NODE_INFO[n.kind].name.toLowerCase()} ${NODE_INFO[n.kind].icon}`; break; }
          }
        }
      }
      promptEl.hidden = !text;
      if (text && promptEl.textContent !== text) promptEl.textContent = text;
    }

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('crowns');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('crowns');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); showLobby(); });
      screen.innerHTML = `<div class="ec-card" style="--bg:url(${c1})">${title}<p class="ec-spin">Joining…</p></div>`;
    } else if (autoJoinOn() && localStorage.getItem(ME_KEY)) void autoStart();
    else showLobby();

    return () => {
      alive = false;
      writeSave();
      cancelAnimationFrame(raf);
      leaveSession();
      stopMusic();
      clearTimeout(sayTimer);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('mouseup', onUp);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      removeEventListener('games:save', writeSave);
      removeEventListener('pagehide', writeSave);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;
export { CHOICE };
