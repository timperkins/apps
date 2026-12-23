// Tim: "You should be able to leave comments about the game too ... infinite every day. But if it's random words,
// then it will instantly delete the comment. It has to have at least one correct word."
// 💬 on a game's card (and in its Esc menu) opens its comments. Anyone can write as many as they like, guests too.
// A comment is comments/{gameId}/list/{id}: { name, text, at, kind? }. One with no correct word (realwords.ts) shows up
// for a moment and is deleted right there; it's never sent, so nobody else sees it.
// Leaving a game asks "Was there anything you'd change?" (askForChange), and code 424 in the picker's search shows
// every game's comments (showAllComments, which needs the `list` index in firestore.indexes.json).
import { addDoc, collection, collectionGroup, limit, onSnapshot, orderBy, query, type Query, serverTimestamp, type Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { playerName } from '../account';
import { holdGame, releaseGame } from '../escmenu';
import { hasRealWord, makeWords, type Words } from './realwords';

const TEXT_MAX = 300;
const PAGE = 50;

/** Tim: "when saying a flaw, leave a game suggestion or a game change." Picked when leaving a game; other comments have none. */
const KINDS = {
  flaw: { label: '🐞 Flaw', hint: 'What’s wrong with it?' },
  change: { label: '🔧 Change', hint: 'I’d change…' },
  idea: { label: '💡 New game idea', hint: 'You should make a game where…' },
};
type Kind = keyof typeof KINDS;

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const listRef = (game: string) => collection(db, 'comments', game, 'list');
const myName = () => (playerName() ?? '').slice(0, 16);

let words: Promise<Words> | null = null;
function loadWords(): Promise<Words> {
  words ??= Promise.all([import('./words.txt?raw'), import('../../games/registry')])
    .then(([list, reg]) => makeWords(list.default, reg.GAMES.flatMap((g) => [g.title, ...(g.subGames ?? [])])))
    .catch((err) => { words = null; throw err; });
  return words;
}

/** "just now", "5 min ago", "3 h ago", then the date. */
function ago(ms: number) {
  const min = Math.floor((Date.now() - ms) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}

const row = (name: string, text: string, at: number) =>
  `<div class="cmt-who"><b>${esc(name || 'Guest')}</b><small>${ago(at)}</small></div><p>${esc(text)}</p>`;

/** Sends a comment, or says 'deleted' when it has no real word (then it's never sent). Throws when it can't be sent. */
async function postComment(game: string, raw: string, kind?: Kind): Promise<'posted' | 'deleted'> {
  const text = tidy(raw);
  if (!hasRealWord(text, await loadWords())) return 'deleted';
  await addDoc(listRef(game), { name: myName(), text, at: serverTimestamp(), ...(kind ? { kind } : {}) });
  return 'posted';
}
const tidy = (raw: string) => raw.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, TEXT_MAX);
const DELETED = '💨 Deleted! A comment needs at least one real word.';
const FAILED = '😕 Couldn’t post that. Check the internet and try again.';

/** Keeps a list of comments fresh, newest first, `count` at most. Returns a stop function. */
function listen(from: Query, count: number, list: HTMLElement, more: HTMLElement, above: (game: string) => string = () => '') {
  // one more than we show, to know if there are older ones
  return onSnapshot(query(from, orderBy('at', 'desc'), limit(count + 1)), (snap) => {
    more.hidden = snap.size <= count;
    list.innerHTML = snap.docs.slice(0, count).map((d) => {
      const v = d.data({ serverTimestamps: 'estimate' });
      const kind = Object.hasOwn(KINDS, String(v.kind)) ? `<span class="cmt-kind">${KINDS[v.kind as Kind].label}</span>` : '';
      const top = above(d.ref.parent.parent?.id ?? '') + kind;
      return `<li>${top ? `<div class="cmt-top">${top}</div>` : ''}${row(String(v.name ?? ''), String(v.text ?? ''), (v.at as Timestamp | null)?.toMillis?.() ?? Date.now())}</li>`;
    }).join('') || '<li class="cmt-none">No comments yet. Be the first!</li>';
  }, (err) => {
    console.warn('[hub] loading comments failed', err);
    list.innerHTML = '<li class="cmt-none">😕 Couldn’t load the comments. Check the internet.</li>';
  });
}

let closeOpen: (() => void) | null = null;
export const commentsOpen = () => !!closeOpen;
export const closeComments = () => closeOpen?.();

/** Opens a game's comments over whatever is showing. A running game holds still, like for the Esc menu. */
export function openComments(game: string, title: string) {
  closeComments();
  holdGame('comments');
  const box = document.createElement('div');
  box.className = 'rules-dim';
  box.innerHTML = `<div class="rules-card cmt-card" role="dialog" aria-label="${esc(title)} comments">
    <button class="rules-x" type="button" data-a="close" aria-label="Close">✕</button>
    <h2>💬 ${esc(title)}</h2>
    <form class="cmt-form">
      <textarea rows="2" maxlength="${TEXT_MAX}" placeholder="What do you think of this game?" aria-label="Your comment" enterkeyhint="send"></textarea>
      <div class="cmt-send"><small>As <b>${esc(myName() || 'Guest')}</b></small><button class="hub-btn small" type="submit">Post</button></div>
    </form>
    <p class="cmt-status" role="status" hidden></p>
    <ul class="cmt-list cmt-gone"></ul>
    <ul class="cmt-list cmt-all"><li class="cmt-none">Loading…</li></ul>
    <button class="hub-btn ghost small cmt-more" type="button" data-a="more" hidden>Show older comments</button>
  </div>`;
  const input = box.querySelector('textarea')!;
  const send = box.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const status = box.querySelector<HTMLElement>('.cmt-status')!;
  const list = box.querySelector<HTMLElement>('.cmt-all')!;
  const gone = box.querySelector<HTMLElement>('.cmt-gone')!;
  const more = box.querySelector<HTMLElement>('.cmt-more')!;

  const say = (text: string) => { status.hidden = !text; status.textContent = text; };

  let show = PAGE;
  let stop = listen(listRef(game), show, list, more);

  const close = () => {
    closeOpen = null;
    stop();
    box.remove();
    releaseGame('comments');
  };
  closeOpen = close;

  /** Shows the comment for a moment, then deletes it in front of you. */
  const poof = (text: string) => {
    const li = document.createElement('li');
    li.innerHTML = row(myName(), text, Date.now());
    gone.replaceChildren(li);
    li.addEventListener('animationend', () => li.remove());
    say(DELETED);
  };

  const post = async () => {
    const text = tidy(input.value);
    if (!text || send.disabled) return;
    send.disabled = true;
    say('');
    try {
      if (await postComment(game, text) === 'deleted') poof(text);
      else say('✅ Posted!');
      input.value = '';
    } catch (err) {
      console.warn('[hub] posting a comment failed', err);
      say(FAILED);
    }
    send.disabled = false;
  };

  box.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (e.target === box || a === 'close') close();
    else if (a === 'more') { stop(); show += PAGE; stop = listen(listRef(game), show, list, more); }
  });
  // keys typed here never reach the game (rules.ts closes this on Esc)
  for (const type of ['keydown', 'keyup', 'keypress'] as const) box.addEventListener(type, (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void post(); }
  });
  box.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void post(); });

  document.body.appendChild(box);
  void loadWords().catch(() => { /* tried again when posting */ });
  // on a phone this would open the keyboard over the comments
  if (matchMedia('(pointer: fine)').matches) input.focus();
}

// ---------- leaving a game ----------

/** Tim: "when you exit it, it will put you in a quick thing that says, was there anything you'd change? And then it
 *  would leave a comment." Shown over the picker; Skip, Esc or a tap outside closes it. */
export function askForChange(game: string, title: string) {
  closeComments();
  const box = document.createElement('div');
  box.className = 'rules-dim';
  box.innerHTML = `<form class="rules-card cmt-ask" role="dialog" aria-label="Was there anything you'd change?">
    <button class="rules-x" type="button" data-a="skip" aria-label="Skip">✕</button>
    <h2>Was there anything you’d change?</h2>
    <p class="cmt-ask-game">${esc(title)}</p>
    <div class="cmt-kinds" role="group" aria-label="What are you leaving?">${(Object.keys(KINDS) as Kind[]).map((k) =>
      `<button type="button" data-kind="${k}" aria-pressed="${k === 'change'}">${KINDS[k].label}</button>`).join('')}</div>
    <input maxlength="${TEXT_MAX}" placeholder="${KINDS.change.hint}" aria-label="What you’d change" autocomplete="off" enterkeyhint="send">
    <p class="cmt-status" role="status" hidden></p>
    <div class="cmt-ask-btns"><button class="hub-btn ghost" type="button" data-a="skip">Skip</button><button class="hub-btn" type="submit">Send</button></div>
  </form>`;
  const input = box.querySelector('input')!;
  const send = box.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const status = box.querySelector<HTMLElement>('.cmt-status')!;
  const say = (text: string) => { status.hidden = !text; status.textContent = text; };
  let kind: Kind = 'change';
  const close = () => {
    if (closeOpen === close) closeOpen = null;
    box.remove();
  };
  closeOpen = close;
  box.addEventListener('click', (e) => {
    if (e.target === box || (e.target as HTMLElement).closest('[data-a="skip"]')) { close(); return; }
    const pick = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as Kind | undefined;
    if (!pick) return;
    kind = pick;
    box.querySelectorAll<HTMLElement>('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
    input.placeholder = KINDS[kind].hint;
    input.focus();
  });
  box.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (send.disabled || !tidy(input.value)) return;
    send.disabled = true;
    say('');
    try {
      const done = await postComment(game, input.value, kind);
      input.value = '';
      if (done === 'posted') {
        say('✅ Thanks! It’s in the comments.');
        setTimeout(close, 1100);
        return;
      }
      say(DELETED);
    } catch (err) {
      console.warn('[hub] posting a comment failed', err);
      say(FAILED);
    }
    send.disabled = false;
  });
  document.body.appendChild(box);
  if (matchMedia('(pointer: fine)').matches) input.focus();
}

// ---------- code 424: every comment ----------

/** Tim: "if you type in the code 424 in search, you can see all the comments and what game it was from." */
export const COMMENTS_CODE = '424';

/** Shows every game's comments in el, newest first; returns a stop function. */
export function showAllComments(el: HTMLElement, titleOf: (game: string) => string) {
  let show = PAGE;
  el.hidden = false;
  el.innerHTML = `<div class="hub-online-big">💬 Every comment</div>
    <ul class="cmt-list cmt-all"><li class="cmt-none">Loading…</li></ul>
    <button class="hub-btn small cmt-more" type="button" data-older hidden>Show older comments</button>`;
  const list = el.querySelector<HTMLElement>('.cmt-all')!;
  const more = el.querySelector<HTMLElement>('.cmt-more')!;
  const start = () => listen(collectionGroup(db, 'list'), show, list, more,
    (game) => `<button class="cmt-game" type="button" data-game="${esc(game)}" title="See this game’s comments">🎮 ${esc(titleOf(game))}</button>`);
  let stop = start();
  const onClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    const game = t.closest<HTMLElement>('[data-game]')?.dataset.game;
    if (game) openComments(game, titleOf(game));
    else if (t.closest('[data-older]')) { stop(); show += PAGE; stop = start(); }
  };
  el.addEventListener('click', onClick);
  return () => { stop(); el.removeEventListener('click', onClick); el.hidden = true; el.innerHTML = ''; };
}
