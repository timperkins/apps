// Tim: "You should be able to leave comments about the game too ... infinite every day. But if it's random words,
// then it will instantly delete the comment. It has to have at least one correct word."
// 💬 on a game's card (and in its Esc menu) opens its comments. Anyone can write as many as they like, guests too.
// A comment is comments/{gameId}/list/{id}: { name, text, at }. One with no correct word (realwords.ts) shows up
// for a moment and is deleted right there; it's never sent, so nobody else sees it.
import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp, type Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { playerName } from '../account';
import { holdGame, releaseGame } from '../escmenu';
import { hasRealWord, makeWords, type Words } from './realwords';

const TEXT_MAX = 300;
const PAGE = 50;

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
  let stop = () => {};
  const listen = () => {
    stop();
    // one more than we show, to know if there are older ones
    stop = onSnapshot(query(listRef(game), orderBy('at', 'desc'), limit(show + 1)), (snap) => {
      more.hidden = snap.size <= show;
      list.innerHTML = snap.docs.slice(0, show).map((d) => {
        const v = d.data({ serverTimestamps: 'estimate' });
        return `<li>${row(String(v.name ?? ''), String(v.text ?? ''), (v.at as Timestamp | null)?.toMillis?.() ?? Date.now())}</li>`;
      }).join('') || '<li class="cmt-none">No comments yet. Be the first!</li>';
    }, (err) => {
      console.warn('[hub] loading comments failed', err);
      list.innerHTML = '<li class="cmt-none">😕 Couldn’t load the comments. Check the internet.</li>';
    });
  };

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
    say('💨 Deleted! A comment needs at least one real word.');
  };

  const post = async () => {
    const text = input.value.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, TEXT_MAX);
    if (!text || send.disabled) return;
    send.disabled = true;
    say('');
    try {
      if (!hasRealWord(text, await loadWords())) {
        poof(text);
      } else {
        await addDoc(listRef(game), { name: myName(), text, at: serverTimestamp() });
        say('✅ Posted!');
      }
      input.value = '';
    } catch (err) {
      console.warn('[hub] posting a comment failed', err);
      say('😕 Couldn’t post that. Check the internet and try again.');
    }
    send.disabled = false;
  };

  box.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (e.target === box || a === 'close') close();
    else if (a === 'more') { show += PAGE; listen(); }
  });
  // keys typed here never reach the game (rules.ts closes this on Esc)
  for (const type of ['keydown', 'keyup', 'keypress'] as const) box.addEventListener(type, (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void post(); }
  });
  box.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void post(); });

  document.body.appendChild(box);
  listen();
  void loadWords().catch(() => { /* tried again when posting */ });
  // on a phone this would open the keyboard over the comments
  if (matchMedia('(pointer: fine)').matches) input.focus();
}
