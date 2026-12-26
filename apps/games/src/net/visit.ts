// Building games where everyone keeps their own board (an island, a picture): step onto a friend's board and build
// there together. Runs on top of together.ts.
//
// The owner holds the real board and is the only one who saves it. A visitor asks for it, gets a copy, and from then
// on every change goes to everyone looking at that board. Changes must say what a square becomes ("tile 12 is a
// house"), not what to do to it ("flip tile 12"), so getting one twice does no harm.
import type { Together } from './together';

export interface VisitOpts<B, E> {
  icon: string;
  /** "island", "picture". */
  what: string;
  /** Your own board, even while you are away. */
  pack: () => B;
  /** Show a friend's board (always check it first: it came from another device). False if it is broken. */
  show: (board: B, owner: string) => boolean | void | Promise<boolean | void>;
  /** Show your own board again. */
  home: () => void;
  /** Change a square: on your own board (`own`), or on the friend's board you are looking at. */
  edit: (e: E, own: boolean) => void;
}

export interface Visits<E> {
  /** You are on a friend's board. */
  readonly away: boolean;
  /** Whose board you see: a player's id. */
  readonly board: number;
  /** The friend's name while you are away. */
  readonly owner: string;
  /** You changed a square. */
  edit(e: E): void;
  /** Your whole board changed at once (undo, a new one): visitors get it again. */
  push(): void;
  goHome(): void;
  /** Call from together's onChange. */
  check(): void;
}

export function visits<S, B, E>(t: Together<S>, o: VisitOpts<B, E>): Visits<E> {
  let at = -1, owner = '', asked = -1, askedAt = 0;
  let early: E[] = []; // changes that came in before the board did
  const guests = new Set<number>();
  let lastMe = t.me;

  const box = document.createElement('div');
  box.className = 'tg-visit';
  box.innerHTML = '<button class="tg-go" hidden></button><div class="tg-list2" hidden></div>';
  t.side.appendChild(box);
  const go = box.querySelector<HTMLButtonElement>('.tg-go')!, list = box.querySelector<HTMLElement>('.tg-list2')!;
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) box.addEventListener(ev, (e) => e.stopPropagation());

  function draw() {
    const friends = t.others();
    go.hidden = !friends.length && at < 0;
    go.textContent = at >= 0 ? `🏠 My ${o.what}` : `${o.icon} Visit`;
    list.replaceChildren(...friends.map((f) => {
      const b = document.createElement('button');
      b.textContent = f.name;
      b.style.setProperty('--c', f.color);
      b.onclick = () => { list.hidden = true; ask(f.id, f.name); };
      return b;
    }));
    if (go.hidden) list.hidden = true;
  }
  go.onclick = () => {
    go.blur();
    if (at >= 0) goHome();
    else if (t.others().length === 1) { const f = t.others()[0]; ask(f.id, f.name); } else list.hidden = !list.hidden;
  };

  function ask(id: number, name: string) {
    asked = id; askedAt = performance.now(); early = [];
    t.say(`Going to ${name}’s ${o.what}…`);
    t.send('v-ask', { to: id });
  }
  function goHome() {
    if (at < 0) return;
    t.send('v-bye', { to: at });
    at = -1; owner = '';
    o.home();
    draw();
  }
  const push = () => { for (const id of guests) t.send('v-board', { to: id, b: o.pack() }); };

  t.listen<{ to: number }>('v-ask', (from, d) => {
    if (d?.to !== t.me) return;
    guests.add(from.id);
    t.send('v-board', { to: from.id, b: o.pack() });
    t.say(`${from.name} came to your ${o.what}!`);
  });
  t.listen<{ to: number }>('v-bye', (from, d) => { if (d?.to === t.me) guests.delete(from.id); });
  t.listen<{ to: number; b: B }>('v-board', async (from, d) => {
    if (d?.to !== t.me || (from.id !== asked && from.id !== at)) return;
    if (from.id === asked && performance.now() - askedAt > 20_000) { asked = -1; return; }
    const arriving = at !== from.id;
    if (arriving && at >= 0) goHome();
    const ok = await o.show(d.b, from.name);
    if (ok === false) { asked = -1; return; }
    at = from.id; owner = from.name; asked = -1;
    for (const e of early) o.edit(e, false);
    early = [];
    if (arriving) t.say(`This is ${from.name}’s ${o.what}. Build something!`);
    draw();
  });
  t.listen<{ o: number; e: E }>('v-edit', (_from, d) => {
    if (!d) return;
    if (d.o === t.me) o.edit(d.e, true);
    else if (d.o === at) o.edit(d.e, false);
    else if (d.o === asked && early.length < 5000) early.push(d.e);
  });
  draw();

  return {
    get away() { return at >= 0; },
    get board() { return at >= 0 ? at : t.me; },
    get owner() { return owner; },
    edit(e) { if (at >= 0 || guests.size) t.send('v-edit', { o: at >= 0 ? at : t.me, e }); },
    push,
    goHome,
    check() {
      const ids = new Set(t.others().map((f) => f.id));
      for (const g of guests) if (!ids.has(g)) guests.delete(g);
      if (at >= 0 && (!ids.has(at) || t.me !== lastMe)) goHome();
      if (t.me !== lastMe) { guests.clear(); asked = -1; }
      lastMe = t.me;
      draw();
    },
  };
}
