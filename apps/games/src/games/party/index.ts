// Party (Tim's handwritten page): not really a game. Up to 6 players join once with a QR code or a code, choose
// their names and make avatars, then the leader presses Choose and everyone picks games together.
// The Party itself lives in src/party/core.ts so it stays connected while you play other games.
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { GAMES } from '../registry';
import * as party from '../../party/core';
import { AVATARS, AVATAR_GROUPS, BACKGROUNDS, avatarArt, avatarName, backgroundCss, pixelAvatar, pixelBg, type PartyLook } from '../../party/avatars';
import { cleanCode } from '../coop/net';
import { playerName } from '../../hub/account';

const esc = (t: string) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const SWATCHES = ['#e64545', '#ff8c1a', '#ffd23f', '#5fd35f', '#2fa66b', '#4fc3f7', '#3d7be0', '#8a4fd8', '#ff6b9d', '#f4f8ff', '#7f8fa0', '#26263a'];

/** Good games for one person, for when nobody else is here yet. */
const ALONE = ['skystitch', 'gem-grotto', 'box-bunny', 'waddle-road', 'shadowpaw', 'sprout-hollow', 'shifter', 'musitions', 'beat-bop', 'lava-leap', 'brick-blitz', 'nova-blitz']
  .filter((id) => GAMES.some((g) => g.id === id));
const aloneBtn = `<div class="pt-row" style="margin-top:14px"><button class="pt-btn ghost" data-a="alone">🎲 On your own? Surprise me<small>opens a good game for one</small></button></div>`;

const game: GameModule = {
  mount(root, { onExit }) {
    const el = document.createElement('div');
    el.className = 'pt-screen';
    root.appendChild(el);
    let view: 'start' | 'edit' | 'lobby' = party.state().connected ? (party.hasName() ? 'lobby' : 'edit') : 'start';
    let msg = '', bad = false, busy = false;
    let qr = '';

    const urlCode = new URLSearchParams(location.search).get('party');
    if (urlCode) {
      // came from a QR code: take the code out of the address so a refresh doesn't join twice
      const u = new URL(location.href);
      u.searchParams.delete('party');
      history.replaceState(history.state, '', u.toString());
    }

    const say = (t: string, isBad = false) => { msg = t; bad = isBad; draw(); };
    const afterJoin = () => { busy = false; msg = ''; view = party.hasName() ? 'lobby' : 'edit'; draw(); };

    async function doJoin(c: string) {
      if (busy) return;
      if (party.state().connected) {
        if (party.state().code === cleanCode(c)) { afterJoin(); return; }
        party.leave();
      }
      busy = true; say('Joining the Party…');
      try { await party.join(c); afterJoin(); } catch (err) { busy = false; say((err as Error).message || 'Couldn’t join.', true); }
    }
    async function doCreate() {
      if (busy) return;
      busy = true; say('Making a Party code…');
      try { await party.create(); afterJoin(); } catch (err) { busy = false; say(`Couldn’t make a Party: ${(err as Error).message}`, true); }
    }

    function memberCard(m: party.Member) {
      const px = party.pixelsOf(m.id);
      const s = party.state();
      const at = m.where ? `🎮 ${esc(GAMES.find((g) => g.id === m.where)?.title ?? m.where)}` : s.phase === 'choose' ? '🔎 choosing' : '🎨 getting ready';
      return `<div class="pt-member"><span class="pt-av" style="background:${esc(backgroundCss(m.look, px.pb))}">${avatarArt(m.look, px.pa)}</span>
        <b>${esc(m.look.name)}${m.leader ? ' 👑' : ''}</b><small>${m.id === s.me ? 'you · ' : ''}${at}</small></div>`;
    }

    function drawStart() {
      return `<div class="pt-card">
        <button class="pt-back" data-a="exit">← Games</button>
        <h1>🎉 Party</h1>
        <p class="pt-sub">Get up to 6 people together <b>once</b>. Make your avatar, then pick games together: when someone picks one, everyone gets asked to join. No codes after this!</p>
        <div class="pt-row"><button class="pt-btn big" data-a="create">Start a Party<small>Friends join with a QR code or a code</small></button></div>${aloneBtn}
        <form class="pt-join"><input class="pt-code-in" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button class="pt-btn" type="submit">Join</button></form>
        <p class="pt-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
      </div>`;
    }

    function drawLobby() {
      const s = party.state();
      const leader = s.role === 'leader';
      const list = s.members;
      const empties = Math.max(0, party.MAX - list.length);
      const leaderName = list.find((m) => m.leader)?.look.name ?? 'the leader';
      return `<div class="pt-card">
        <button class="pt-back" data-a="exit">← Games</button>
        <h1>🎉 Party</h1>
        ${s.reconnecting ? '<p class="pt-msg">Reconnecting to the Party…</p>' : ''}
        <h2>Invite people (${list.length}/${party.MAX})</h2>
        <div class="pt-invitebox">${qr ? `<img src="${qr}" alt="QR code to join">` : ''}<div><div>Scan the QR code or type</div><div class="pt-bigcode">${esc(s.code)}</div><div class="pt-tip">at games.trom.dev → Party → Join</div></div></div>
        <h2>Who's here</h2>
        <div class="pt-members">${list.map(memberCard).join('')}${'<div class="pt-member empty">waiting…</div>'.repeat(empties)}</div>
        <div class="pt-row" style="margin-top:18px">
          <button class="pt-btn ghost" data-a="edit">🎨 Edit my avatar</button>
          ${s.phase === 'choose'
            ? `<button class="pt-btn big" data-a="list">Choose<small>back to the games</small></button>`
            : leader ? `<button class="pt-btn big" data-a="choose">Choose<small>everyone goes to pick games</small></button>` : `<span class="pt-tip">Waiting for ${esc(leaderName)} to press <b>Choose</b>…</span>`}
        </div>
        ${list.length === 1 ? aloneBtn : ''}
        <div class="pt-row" style="margin-top:14px"><button class="pt-btn ghost" data-a="leave">${leader ? 'End the Party' : 'Leave the Party'}</button></div>
        <p class="pt-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
      </div>`;
    }

    function choiceAvatar(kind: string, name: string, from: string | undefined, look: PartyLook) {
      const l = { kind, color: kind === look.kind ? look.color : '' };
      return `<button class="pt-choice${look.kind === kind ? ' on' : ''}" data-kind="${kind}"><span class="pt-av" style="background:rgba(255,255,255,.08)">${avatarArt(l, pixelAvatar())}</span>${esc(name)}${from ? `<small>${esc(from)}</small>` : ''}</button>`;
    }

    function drawEdit() {
      const look = party.myLook();
      if (!look.name) look.name = playerName() ?? '';
      const pa = pixelAvatar(), pb = pixelBg();
      const hasPixelGame = GAMES.some((g) => g.id === 'pixel-art');
      const kind = AVATARS.find((a) => a.id === look.kind);
      return `<div class="pt-card">
        <button class="pt-back" data-a="done">← Back</button>
        <h1>🎨 Your avatar</h1>
        <div class="pt-editor">
          <div class="pt-preview">
            <span class="pt-av" style="background:${esc(backgroundCss(look, pb))}">${avatarArt(look, pa)}</span>
            <input class="pt-name-in" maxlength="14" placeholder="Your name" value="${esc(look.name)}" autocomplete="off">
            <button class="pt-btn" data-a="done">Done</button>
          </div>
          <div>
            ${AVATAR_GROUPS.map((g) => `<div class="pt-group">${g === 'Holiday' ? 'Snowman & jack-o-lantern' : g === 'People' ? 'People from the games' : g === 'Monsters' ? 'Monsters & enemies' : 'Bosses'}</div>
              <div class="pt-grid">${AVATARS.filter((a) => a.group === g).map((a) => choiceAvatar(a.id, a.name, a.from, look)).join('')}</div>`).join('')}
            ${pa ? `<div class="pt-group">Pixel Art</div><div class="pt-grid">${choiceAvatar('pixel', 'My pixel art', undefined, look)}</div>`
              : hasPixelGame ? '<p class="pt-tip">Tip: draw something in <b>Pixel Art</b> and pick it as your avatar there.</p>' : ''}
            ${look.kind !== 'pixel' ? `<div class="pt-group">Color</div>
            <div class="pt-colors">
              <button class="pt-default${look.color ? '' : ' on'}" data-color="">Default</button>
              ${SWATCHES.map((c) => `<button class="pt-swatch${look.color === c ? ' on' : ''}" style="background:${c}" data-color="${c}" aria-label="${c}"></button>`).join('')}
              <input type="color" data-a="pick" value="${look.color || kind?.color || '#ffffff'}" title="Any color">
            </div>` : ''}
            <div class="pt-group">Background</div>
            <div class="pt-grid pt-bgs">
              ${BACKGROUNDS.map((b) => `<button class="pt-choice${look.bg === b.id ? ' on' : ''}" data-bg="${b.id}"><span class="pt-bgprev" style="background:${esc(b.css)}"></span>${esc(b.name)}</button>`).join('')}
              <button class="pt-choice${look.bg === 'color' ? ' on' : ''}" data-bg="color"><span class="pt-bgprev" style="background:${esc(look.bgColor)}"></span>One color</button>
              ${pb ? `<button class="pt-choice${look.bg === 'pixel' ? ' on' : ''}" data-bg="pixel"><span class="pt-bgprev" style="background:${esc(backgroundCss({ bg: 'pixel', bgColor: '' }, pb))}"></span>My pixel art</button>` : ''}
            </div>
            ${look.bg === 'color' ? `<div class="pt-colors" style="margin-top:8px">${SWATCHES.map((c) => `<button class="pt-swatch${look.bgColor === c ? ' on' : ''}" style="background:${c}" data-bgcolor="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-a="bgpick" value="${look.bgColor}"></div>` : ''}
            <p class="pt-tip">${esc(avatarName(look.kind))} · everyone in the Party sees this.</p>
          </div>
        </div>
      </div>`;
    }

    function draw() {
      if (view !== 'start' && !party.state().connected && !party.state().reconnecting) view = 'start';
      el.innerHTML = view === 'start' ? drawStart() : view === 'edit' ? drawEdit() : drawLobby();
      if (view === 'lobby' && !qr && party.state().code) {
        const c = party.state().code;
        void QRCode.toDataURL(party.joinUrl(), { margin: 1, width: 300 }).then((u) => { if (party.state().code === c) { qr = u; draw(); } });
      }
      const nameIn = el.querySelector<HTMLInputElement>('.pt-name-in');
      nameIn?.addEventListener('input', () => {
        const l = party.myLook();
        l.name = nameIn.value;
        party.setLook(l);
      });
      el.querySelector<HTMLInputElement>('[data-a="pick"]')?.addEventListener('input', (e) => update({ color: (e.target as HTMLInputElement).value }, false));
      el.querySelector<HTMLInputElement>('[data-a="pick"]')?.addEventListener('change', () => draw());
      el.querySelector<HTMLInputElement>('[data-a="bgpick"]')?.addEventListener('input', (e) => update({ bgColor: (e.target as HTMLInputElement).value }, false));
      el.querySelector<HTMLInputElement>('[data-a="bgpick"]')?.addEventListener('change', () => draw());
      const codeIn = el.querySelector<HTMLInputElement>('.pt-code-in');
      codeIn?.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      el.querySelector('form')?.addEventListener('submit', (e) => { e.preventDefault(); void doJoin(codeIn!.value); });
    }

    function update(p: Partial<PartyLook>, redraw = true) {
      const l = { ...party.myLook(), ...p };
      if (!l.name) l.name = el.querySelector<HTMLInputElement>('.pt-name-in')?.value || playerName() || '';
      party.setLook(l);
      if (redraw) draw();
      else {
        const prev = el.querySelector<HTMLElement>('.pt-preview .pt-av');
        if (prev) { prev.style.background = backgroundCss(l, pixelBg()); prev.innerHTML = avatarArt(l, pixelAvatar()); }
      }
    }

    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      const kind = t.closest<HTMLElement>('[data-kind]')?.dataset.kind;
      const color = t.closest<HTMLElement>('[data-color]')?.dataset.color;
      const bg = t.closest<HTMLElement>('[data-bg]')?.dataset.bg;
      const bgColor = t.closest<HTMLElement>('[data-bgcolor]')?.dataset.bgcolor;
      if (kind) return update({ kind, color: '' });
      if (color !== undefined) return update({ color });
      if (bg) return update({ bg });
      if (bgColor) return update({ bgColor });
      switch (a) {
        case 'exit': onExit(); break;
        case 'create': void doCreate(); break;
        case 'edit': view = 'edit'; msg = ''; draw(); break;
        case 'done': {
          const nm = el.querySelector<HTMLInputElement>('.pt-name-in')?.value.trim();
          if (!nm) { el.querySelector<HTMLInputElement>('.pt-name-in')?.focus(); return; }
          update({ name: nm }, false);
          view = party.state().connected ? 'lobby' : 'start';
          draw();
          break;
        }
        case 'choose': party.choose(); break;
        case 'alone': location.hash = ALONE[Math.floor(Math.random() * ALONE.length)]; break;
        case 'list': location.hash = ''; break;
        case 'leave': party.leave(); qr = ''; view = 'start'; msg = ''; draw(); break;
      }
    });
    // typing your name or a code shouldn't reach anything else
    el.addEventListener('keydown', (e) => e.stopPropagation());

    const off = party.onChange(() => { if (view !== 'edit') draw(); });
    draw();
    if (urlCode && !busy) void doJoin(urlCode);
    else if (view === 'edit') setTimeout(() => el.querySelector<HTMLInputElement>('.pt-name-in')?.focus(), 0);

    return () => { off(); el.remove(); };
  },
};

export default game;
