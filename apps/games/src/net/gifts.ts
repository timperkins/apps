// See what your friends have and send them presents (Owen's page: "you can see their money, things, upgrades, and
// rebirth stuff. You can gift things/money to people"). For every clicker and auto clicker game.
//
//   giftBox(friends, game)     a 🎁 button under 👥 in any game that plays through together.ts
//   giftPanel(host, source)    only the button and the page, for a game with its own way of playing together
//
// A present leaves your game right away and is added to your friend's game, and their game answers. If it can't take the
// present (no room) or never answers, you get it back. Presents only change what you have, never what you made, so
// sending money back and forth can't earn a rebirth.
import './gifts.css';
import type { Together } from './together';

export interface Thing {
  id: string;
  name: string;
  /** An emoji, a game's own <svg> text, or a drawing. */
  icon: string | (() => HTMLElement | SVGElement);
  own(): number;
  /** How many you can give away, when that's not all of them. */
  spare?(): number;
  /** Changes how many you have (below 0 takes away). `changed()` is called after. */
  add(n: number): void;
  /** Why this many more can't come in, like "has no room". Left out or '': it's fine. */
  full?(n: number): string;
  /** Only to look at: it can't be a present. */
  fixed?: boolean;
}

export interface GiftGame {
  /** What the money is called, like "gold". */
  money: string;
  fmt(n: number): string;
  have(): number;
  /** Changes only what you have, not what you ever made. */
  addMoney(n: number): void;
  perSec?(): number;
  things: Thing[];
  /** Every upgrade there is, and which ones you have (or which level). */
  upgrades?: { id: string; name: string }[];
  hasUpgrade?(id: string): boolean | number;
  /** Rebirth stuff and anything else worth showing: [what, how much]. */
  facts?(): [string, string][];
  /** Redraw and save after a present. */
  changed(): void;
  /** Why presents don't work right now, like "You're in a friend's mine". */
  closed?(): string;
}

/** What a player shows the others. */
export interface Stuff { m: number; r: number; t: Record<string, number>; u: Record<string, number>; f: [string, string][] }
export interface Person { id: number; name: string; color: string; stuff: Stuff | null }
export interface GiftSource {
  money?: Pick<GiftGame, 'money' | 'fmt' | 'have'>;
  /** Not all of them have to be there: only the ones somebody has are shown. */
  things: Pick<Thing, 'id' | 'name' | 'icon' | 'own' | 'spare' | 'fixed'>[];
  upgrades?: { id: string; name: string }[];
  people(): Person[];
  /** `what` is '$' or a thing's id. */
  give(to: Person, what: string, n: number): void;
  closed?(): string;
}

const PARTS: [number, string][] = [[0.1, 'A bit'], [0.25, 'A quarter'], [0.5, 'Half']];
const COUNTS = [1, 10, 100];
const spare = (t: Pick<Thing, 'own' | 'spare'>) => Math.max(0, Math.floor(t.spare ? t.spare() : t.own()));
const count = (n: number) => (n < 1e6 ? Math.floor(n).toLocaleString('en-US') : n.toExponential(1).replace('e+', '×10^'));

/** "1.2K gold", or just "$1.2K". */
const amount = (g: Pick<GiftGame, 'money' | 'fmt'>, n: number) => { const t = g.fmt(n); return t[0] === '$' ? t : `${t} ${g.money}`; };

/** The 🎁 button and its page. Call `check()` now and then; it hides the button while nobody is there. */
export function giftPanel(host: HTMLElement, side: HTMLElement, src: GiftSource) {
  const btn = document.createElement('button');
  btn.className = 'gf-tab'; btn.hidden = true;
  btn.textContent = '🎁'; btn.title = 'See your friends’ stuff and give presents';
  btn.setAttribute('aria-label', btn.title);
  side.appendChild(btn);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) btn.addEventListener(ev, (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => { e.stopPropagation(); btn.blur(); open(); });

  let page: HTMLElement | null = null, who = -1, tab: 'see' | 'give' = 'see', many = 1, shape = '', note = '', noteT = 0;
  const put = (parent: Element, tag: string, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  function thingRow(parent: Element, t: GiftSource['things'][number], tag: string) {
    const row = put(parent, tag, 'gf-thing'), ic = put(row, 'span', 'gf-ic');
    if (typeof t.icon !== 'string') ic.appendChild(t.icon());
    else if (t.icon[0] === '<') ic.innerHTML = t.icon; // our own drawing, never from a friend
    else ic.textContent = t.icon;
    put(row, 'b', '', t.name);
    put(row, 'em').dataset.n = t.id;
    return row as HTMLButtonElement;
  }

  /** Builds the page again only when what's on it changes, so a button never goes away under a finger. */
  function draw() {
    if (!page) return;
    const people = src.people();
    if (!people.length) return close();
    const p = people.find((x) => x.id === who) ?? people[0];
    who = p.id;
    const s = p.stuff, shut = src.closed?.() ?? '';
    const theirs = s ? src.things.filter((t) => s.t[t.id] > 0) : [], mine = src.things.filter((t) => !t.fixed && t.own() > 0);
    const ups = s ? (src.upgrades ?? []).filter((u) => s.u[u.id] > 0) : [];
    const now = [people.map((x) => `${x.id}${x.name}`).join(), who, tab, many, shut, !!s, (tab === 'see' ? theirs : mine).map((t) => t.id).join(), ups.map((u) => `${u.id}${s!.u[u.id]}`).join(), s?.f.map((f) => f[0]).join()].join('|');
    const body = page.querySelector<HTMLElement>('.gf-body')!;
    if (now !== shape) {
      shape = now;
      const pick = page.querySelector<HTMLElement>('.gf-who')!;
      pick.replaceChildren();
      for (const x of people) {
        const b = put(pick, 'button', x.id === who ? 'on' : '', x.name);
        b.dataset.who = String(x.id); b.style.setProperty('--c', x.color);
      }
      page.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      body.replaceChildren();
      if (tab === 'see') {
        if (!s) put(body, 'p', 'gf-none', `Looking at ${p.name}’s game…`);
        else {
          if (src.money) { const m = put(body, 'div', 'gf-money'); put(m, 'b').dataset.v = 'm'; put(m, 'small').dataset.v = 'r'; }
          if (s.f.length) {
            const dl = put(body, 'dl');
            s.f.forEach(([k], i) => { put(dl, 'dt', '', k); put(dl, 'dd').dataset.f = String(i); });
          }
          put(body, 'h3', '', 'Things');
          if (theirs.length) { const l = put(body, 'div', 'gf-things'); for (const t of theirs) thingRow(l, t, 'div'); } else put(body, 'p', 'gf-none', 'Nothing yet. Maybe give them something?');
          if (src.upgrades) {
            put(body, 'h3', '', `Upgrades: ${ups.length} of ${src.upgrades.length}`);
            if (ups.length) { const l = put(body, 'div', 'gf-ups'); for (const u of ups) put(l, 'span', '', s.u[u.id] > 1 ? `${u.name} (level ${count(s.u[u.id])})` : u.name); }
          }
        }
      } else if (shut) put(body, 'p', 'gf-none', shut);
      else {
        if (src.money) {
          put(body, 'h3', '', `Give ${src.money.money}`);
          const l = put(body, 'div', 'gf-parts');
          for (const [part, text] of PARTS) { const b = put(l, 'button', '', text); b.dataset.part = String(part); put(b, 'small'); }
        }
        const h = put(body, 'h3', '', 'Give things ');
        for (const c of COUNTS) put(h, 'button', `gf-many${c === many ? ' on' : ''}`, `×${c}`).dataset.many = String(c);
        if (mine.length) { const l = put(body, 'div', 'gf-things'); for (const t of mine) thingRow(l, t, 'button').dataset.give = t.id; } else put(body, 'p', 'gf-none', 'You don’t have any things yet.');
      }
    }
    const set = (e: Element | null, text: string) => { if (e && e.textContent !== text) e.textContent = text; };
    if (tab === 'see' && s) {
      if (src.money) { set(body.querySelector('[data-v=m]'), amount(src.money, s.m)); set(body.querySelector('[data-v=r]'), s.r > 0 ? `${src.money.fmt(s.r)} every second` : ''); }
      s.f.forEach((f, i) => set(body.querySelector(`[data-f="${i}"]`), f[1]));
      body.querySelectorAll<HTMLElement>('[data-n]').forEach((e) => set(e, `×${count(s.t[e.dataset.n!] ?? 0)}`));
    } else if (tab === 'give') {
      body.querySelectorAll<HTMLButtonElement>('[data-part]').forEach((b) => {
        const n = Math.floor(src.money!.have() * Number(b.dataset.part));
        set(b.querySelector('small'), src.money!.fmt(n)); b.disabled = n < 1;
      });
      body.querySelectorAll<HTMLButtonElement>('[data-give]').forEach((b) => {
        const t = src.things.find((x) => x.id === b.dataset.give)!;
        set(b.querySelector('em'), `you have ${count(t.own())}`); b.disabled = spare(t) < 1;
      });
    }
    const n = page.querySelector<HTMLElement>('.gf-note')!;
    set(n, note);
  }

  function open() {
    if (page) return;
    if (document.pointerLockElement) document.exitPointerLock();
    shape = note = '';
    page = document.createElement('div');
    page.className = 'gf-dim';
    page.innerHTML = `<div class="gf-page" role="dialog" aria-label="Friends and presents"><button class="gf-x" data-x aria-label="Close">✕</button>
      <h2>🎁 Friends</h2><div class="gf-who"></div><div class="gf-tabs"><button data-tab="see">👀 Their stuff</button><button data-tab="give">🎁 Give a present</button></div>
      <div class="gf-body"></div><p class="gf-note" aria-live="polite"></p></div>`;
    page.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (e.target === page || b?.dataset.x !== undefined) return close();
      if (!b) return;
      const p = src.people().find((x) => x.id === who);
      if (b.dataset.who) { who = Number(b.dataset.who); page!.querySelector('.gf-body')!.scrollTop = 0; }
      if (b.dataset.tab) tab = b.dataset.tab as typeof tab;
      if (b.dataset.many) many = Number(b.dataset.many);
      if (p && b.dataset.part) { const n = Math.floor(src.money!.have() * Number(b.dataset.part)); if (n >= 1) src.give(p, '$', n); }
      if (p && b.dataset.give) { const t = src.things.find((x) => x.id === b.dataset.give)!, n = Math.min(many, spare(t)); if (n >= 1) src.give(p, t.id, n); }
      draw();
    });
    // nothing done on this page should play the game behind it
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'wheel', 'click'])
      page.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && (e as KeyboardEvent).key === 'Escape') close(); });
    host.appendChild(page);
    draw();
    page.querySelector<HTMLElement>('.gf-x')!.focus({ preventScroll: true });
  }
  function close() { page?.remove(); page = null; }

  return {
    check() { btn.hidden = !src.people().length; if (page) draw(); },
    /** A line on the page, if it's open. Says if it was. */
    tell(text: string) {
      if (!page) return false;
      note = text; clearTimeout(noteT); noteT = window.setTimeout(() => { note = ''; draw(); }, 4000);
      draw();
      return true;
    },
    close() { close(); btn.remove(); clearTimeout(noteT); },
  };
}

// ---------- the version for together.ts ----------
interface Gift { k: number; to: number; w: string; n: number }
interface Answer { k: number; to: number; no: string }
/** No answer for this long: the present comes back. */
const WAIT = 8000;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const words = (v: unknown, max: number) => String(v ?? '').slice(0, max);

/** What came in from another device, made safe to show. */
export function cleanStuff(d: unknown, was?: Stuff): Stuff {
  const x = (d && typeof d === 'object' ? d : {}) as Partial<Stuff>;
  const counts = (v: unknown) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 300).map(([k, n]) => [k, num(n)])) : null);
  return {
    m: num(x.m), r: num(x.r), t: counts(x.t) ?? was?.t ?? {}, u: counts(x.u) ?? was?.u ?? {},
    f: Array.isArray(x.f) ? x.f.slice(0, 8).filter(Array.isArray).map((f) => [words(f[0], 40), words(f[1], 40)]) : was?.f ?? [],
  };
}

export function giftBox<S extends object>(t: Together<S>, root: HTMLElement, g: GiftGame) {
  const seen = new Map<number, Stuff>();
  const waiting = new Map<number, Gift & { name: string; timer: number }>();
  /** Presents that came in, by who and which. */
  const had = new Map<string, { w: string; n: number }>();
  let k = Math.floor(Math.random() * 1e9), sent = '', sentAt = 0;
  const thing = (id: string) => g.things.find((x) => x.id === id);
  const label = (w: string, n: number) => (w === '$' ? amount(g, n) : `${n > 1 ? `${count(n)} × ` : ''}${thing(w)?.name ?? 'a present'}`);
  const add = (w: string, n: number) => { if (w === '$') g.addMoney(n); else thing(w)?.add(n); };
  const tell = (text: string) => { if (!panel.tell(text)) t.say(text); };

  const panel = giftPanel(root, t.side, {
    money: g, things: g.things, upgrades: g.upgrades, closed: g.closed,
    people: () => t.others().map((o) => ({ id: o.id, name: o.name, color: o.color, stuff: seen.get(o.id) ?? null })),
    give(to, w, n) {
      if (g.closed?.()) return;
      const gift = { k: ++k, to: to.id, w, n };
      add(w, -n); g.changed();
      waiting.set(gift.k, { ...gift, name: to.name, timer: window.setTimeout(() => {
        // their phone may be asleep and only get the present later: then it has to go away again, since you have it back
        t.send('gift-back', { k: gift.k, to: to.id });
        back(gift.k, `${to.name} didn’t answer`);
      }, WAIT) });
      t.send('gift', gift);
    },
  });
  function back(key: number, why: string) {
    const x = waiting.get(key);
    if (!x) return;
    clearTimeout(x.timer); waiting.delete(key);
    add(x.w, x.n); g.changed();
    tell(`${why}, so you got your present back.`);
  }

  t.listen<Partial<Gift>>('gift', (from, d) => {
    if (!d || d.to !== t.me) return;
    const key = Number(d.k), w = String(d.w), n = w === '$' ? num(d.n) : Math.floor(num(d.n)), it = thing(w);
    const answer = (no: string) => t.send('gift-ok', { k: key, to: from.id, no } satisfies Answer);
    if (had.has(`${from.id}:${key}`)) return answer('');
    if (!n || (w !== '$' && (!it || it.fixed))) return answer('can’t take that');
    const no = g.closed?.() ? 'can’t get presents right now' : it?.full?.(n) ?? '';
    if (no) return answer(no);
    had.set(`${from.id}:${key}`, { w, n });
    add(w, n); g.changed();
    answer('');
    tell(`🎁 ${from.name} gave you ${label(w, n)}!`);
  });
  t.listen<Partial<Answer>>('gift-ok', (from, d) => {
    if (!d || d.to !== t.me) return;
    const x = waiting.get(Number(d.k));
    if (!x || x.to !== from.id) return;
    if (d.no) return back(x.k, `${x.name} ${words(d.no, 60)}`);
    clearTimeout(x.timer); waiting.delete(x.k);
    tell(`🎁 You gave ${x.name} ${label(x.w, x.n)}!`);
  });
  t.listen<Partial<Gift>>('gift-back', (from, d) => {
    const key = `${from.id}:${Number(d?.k)}`, x = had.get(key);
    if (!x || d?.to !== t.me) return;
    had.delete(key);
    add(x.w, -x.n); g.changed();
    tell(`${from.name} took a late present back.`);
  });
  t.listen('stuff', (from, d) => { seen.set(from.id, cleanStuff(d, seen.get(from.id))); });

  // once a second: the money every time, the rest only when it changed or somebody came
  const timer = setInterval(() => {
    const now = new Set(t.others().map((o) => o.id));
    for (const id of seen.keys()) if (!now.has(id)) seen.delete(id);
    panel.check();
    if (!now.size) { sent = ''; return; }
    const things: Record<string, number> = {};
    for (const x of g.things) { const n = x.own(); if (n > 0) things[x.id] = n; }
    const ups: Record<string, number> = {};
    for (const u of g.upgrades ?? []) { const n = Number(g.hasUpgrade?.(u.id) ?? 0); if (n > 0) ups[u.id] = n; }
    const more = { t: things, u: ups, f: g.facts?.() ?? [] };
    const key = `${t.code}${t.me}|${[...now].join()}|${JSON.stringify(more)}`;
    const money = { m: g.have(), r: g.perSec?.() ?? 0 };
    if (key !== sent || performance.now() - sentAt > 15_000) { sent = key; sentAt = performance.now(); t.send('stuff', { ...money, ...more }); } else t.send('stuff', money);
  }, 1000);

  return () => {
    clearInterval(timer);
    // presents nobody answered yet come back before the game is gone
    for (const x of waiting.values()) { clearTimeout(x.timer); add(x.w, x.n); }
    if (waiting.size) g.changed();
    waiting.clear();
    panel.close();
  };
}
