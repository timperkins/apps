// Hub screens: the first page (create profile / log in / guest), the profile page with O-Bucks,
// Owen's gift code, the item shop and stats, the top bar, and the credits.
import * as account from './account';
import { COIN, CURRENCY, ITEMS, type ItemKind } from './items';
import { GAMES } from '../games/registry';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A name in the player's bought colour (gradients paint the letters). */
export function nameTag(p: account.Profile) {
  const l = account.look(p);
  const style = l.color.startsWith('linear') ? `background:${l.color};-webkit-background-clip:text;background-clip:text;color:transparent` : `color:${l.color}`;
  return `<span class="hub-name" style="${style}">${esc(p.username)}</span>${l.badge ? ` <span class="hub-badge">${l.badge}</span>` : ''}`;
}

export function topBar(): string {
  const p = account.getProfile();
  if (account.getMode() === 'in' && p) {
    const l = account.look(p);
    return `<a class="hub-me" href="#me"><span class="hub-av">${l.avatar}</span>${nameTag(p)}<span class="hub-coins">${COIN} ${p.coins}</span></a>`;
  }
  return `<a class="hub-me" href="#me"><span class="hub-av">👤</span><span class="hub-name">Guest</span><span class="hub-coins">Log in</span></a>`;
}

// ---------- first page ----------

export function welcome(board: HTMLElement) {
  let form: 'none' | 'create' | 'login' = 'none';
  let error = '';
  let busy = false;
  let name = '';

  const draw = () => {
    if (form === 'none') {
      board.innerHTML = `
        <h1>Games by Owen</h1>
        <p class="sub">Make a profile to save your progress on any phone or computer.</p>
        <div class="hub-choices">
          <button class="hub-big" data-a="create"><span>✨</span>Create profile</button>
          <button class="hub-big" data-a="login"><span>🔑</span>Log in</button>
          <button class="hub-big ghost" data-a="guest"><span>👤</span>Play as guest<small>Doesn't save progress</small></button>
        </div>
        <button class="hub-link" data-a="credits">Credits</button>`;
      return;
    }
    const create = form === 'create';
    board.innerHTML = `
      <h1>${create ? 'Create profile' : 'Log in'}</h1>
      <p class="sub">${create ? 'No email needed. Make up a username (like pizzalover) and a password that is a number from 1 to 100,000,000 (like 66751746). Every profile has a different password, so if yours is taken, pick another number. Log in with it on any phone or computer.' : 'Type the username and password you made.'}</p>
      <form class="hub-form">
        <label>Username<input name="u" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="16" value="${esc(name)}" required></label>
        <label>Password${create ? ' (a number, 1 to 100,000,000)' : ''}<input name="p" type="password" ${create ? 'inputmode="numeric" pattern="[0-9]*" maxlength="9" ' : ''}autocomplete="${create ? 'new-password' : 'current-password'}" required></label>
        ${create ? '<label>Password again<input name="p2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="9" autocomplete="new-password" required></label>' : ''}
        ${error ? `<p class="hub-err">${esc(error)}</p>` : ''}
        <div class="hub-row">
          <button type="button" class="hub-btn ghost" data-a="back">Back</button>
          <button class="hub-btn" ${busy ? 'disabled' : ''}>${busy ? 'Wait…' : create ? 'Create' : 'Log in'}</button>
        </div>
      </form>`;
    const f = board.querySelector<HTMLFormElement>('form')!;
    (f.elements.namedItem(name ? 'p' : 'u') as HTMLInputElement).focus();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const u = (f.elements.namedItem('u') as HTMLInputElement).value;
      const p = (f.elements.namedItem('p') as HTMLInputElement).value;
      name = u;
      if (create && p !== (f.elements.namedItem('p2') as HTMLInputElement).value) {
        error = "The two passwords aren't the same.";
        return draw();
      }
      busy = true;
      error = '';
      draw();
      const err = create ? await account.createProfile(u, p) : await account.logIn(u, p);
      busy = false;
      if (err) {
        error = err;
        draw();
      }
      // on success the account change re-routes to the games
    });
  };

  board.onclick = (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'create' || a === 'login') { form = a; error = ''; draw(); }
    else if (a === 'back') { form = 'none'; error = ''; draw(); }
    else if (a === 'guest') account.playAsGuest();
    else if (a === 'credits') showCredits();
  };
  draw();
}

// ---------- credits ----------

export function showCredits() {
  const el = document.createElement('div');
  el.className = 'hub-dim';
  el.innerHTML = `<div class="hub-modal credits" role="dialog" aria-label="Credits">
    <h2>Games by Owen</h2>
    <dl>
      <dt>Creator of games</dt><dd>Owen</dd>
      <dt>Used to make games</dt><dd>Claude.ai</dd>
      <dt>Others that helped with ideas</dt><dd>Dad, Mum, Roger, Calvin</dd>
    </dl>
    <button class="hub-btn" data-a="close">Close</button>
  </div>`;
  el.addEventListener('click', (e) => {
    if (e.target === el || (e.target as HTMLElement).closest('[data-a="close"]')) el.remove();
  });
  document.body.appendChild(el);
}

// ---------- profile page ----------

const KIND_TITLE: Record<ItemKind, string> = { avatar: 'Faces', color: 'Name colours', badge: 'Badges' };

function gameTitle(id: string) {
  return GAMES.find((g) => g.id === id)?.title ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function profilePage(board: HTMLElement) {
  let msg = '';
  let msgOk = false;
  let busy = false;

  const draw = () => {
    const scroll = window.scrollY;
    const p = account.getProfile();
    if (account.getMode() !== 'in' || !p) {
      board.innerHTML = `
        <div class="hub-head"><a class="hub-btn ghost small" href="#">← Games</a></div>
        <h1>You're a guest</h1>
        <p class="sub">Guests don't save progress, ${CURRENCY} or stats. Make a profile (your guest progress comes with you) or log in.</p>
        <div class="hub-choices"><button class="hub-big" data-a="first"><span>✨</span>Create profile or log in</button></div>`;
      return;
    }
    const l = account.look(p);
    const shop = (['avatar', 'color', 'badge'] as ItemKind[]).map((kind) => {
      const tiles = ITEMS.filter((i) => i.kind === kind).map((i) => {
        const owned = p.items.includes(i.id);
        const on = p[kind] === i.id;
        const face = kind === 'avatar' ? i.look : kind === 'color'
          ? `<i class="hub-swatch" style="background:${i.look}"></i>` : i.look || '—';
        return `<button class="hub-item ${on ? 'on' : ''} ${owned ? 'owned' : ''}" data-item="${i.id}" ${busy ? 'disabled' : ''}>
          <span class="hub-item-face">${face}</span><b>${i.name}</b>
          <em>${on ? 'Wearing' : owned ? 'Use' : `${COIN} ${i.price}`}</em></button>`;
      }).join('');
      return `<h3>${KIND_TITLE[kind]}</h3><div class="hub-items">${tiles}</div>`;
    }).join('');
    const games = Object.keys(p.stats).filter((g) => Object.keys(p.stats[g] ?? {}).length).sort((a, b) => gameTitle(a).localeCompare(gameTitle(b)));
    const stats = games.length
      ? games.map((g) => `<div class="hub-stat"><b>${esc(gameTitle(g))}</b>${Object.entries(p.stats[g]).map(([k, v]) => `<span>${esc(k)}: <strong>${v.toLocaleString('en-US')}</strong></span>`).join('')}</div>`).join('')
      : '<p class="hub-dim-t">Play games to fill this up. Things like your tic tac toe wins show here.</p>';

    board.innerHTML = `
      <div class="hub-head"><a class="hub-btn ghost small" href="#">← Games</a><button class="hub-btn ghost small" data-a="logout">Log out</button></div>
      <div class="hub-hero"><span class="hub-av big">${l.avatar}</span><div><h1>${nameTag(p)}</h1><p class="hub-coins big">${COIN} ${p.coins} ${CURRENCY}</p></div></div>

      <h2>Get ${CURRENCY}</h2>
      <p class="hub-dim-t">Ask Owen. He types his secret code and how many to give.</p>
      <form class="hub-gift">
        <input name="code" inputmode="numeric" autocomplete="off" placeholder="Owen's code" aria-label="Owen's code">
        <input name="n" type="number" min="1" max="1000" placeholder="How many" aria-label="How many">
        <button class="hub-btn" ${busy ? 'disabled' : ''}>Give</button>
      </form>
      ${msg ? `<p class="${msgOk ? 'hub-ok' : 'hub-err'}">${esc(msg)}</p>` : ''}

      <h2>Profile shop</h2>
      ${shop}

      <h2>Stats</h2>
      <div class="hub-stats">${stats}</div>`;
    window.scrollTo(0, scroll);

    board.querySelector<HTMLFormElement>('.hub-gift')!.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.currentTarget as HTMLFormElement;
      const code = (f.elements.namedItem('code') as HTMLInputElement).value;
      const n = Number((f.elements.namedItem('n') as HTMLInputElement).value);
      busy = true;
      draw();
      const err = await account.redeemCode(code, n);
      busy = false;
      msg = err ?? `You got ${Math.floor(n)} ${CURRENCY}!`;
      msgOk = !err;
      draw();
    });
  };

  board.onclick = async (e) => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'logout') {
      busy = true;
      draw();
      await account.logOut();
      location.hash = '';
      return;
    }
    if (a === 'first') {
      account.leaveGuest();
      location.hash = '';
      return;
    }
    const id = t.closest<HTMLElement>('[data-item]')?.dataset.item;
    const item = ITEMS.find((i) => i.id === id);
    const p = account.getProfile();
    if (!item || !p || busy) return;
    busy = true;
    msg = '';
    if (!p.items.includes(item.id)) {
      const err = await account.buyItem(item);
      if (err) { msg = err; msgOk = false; }
      else { await account.equip(item); msg = `You got the ${item.name}!`; msgOk = true; }
    } else {
      await account.equip(item);
    }
    busy = false;
    draw();
  };

  draw();
  return draw;
}
