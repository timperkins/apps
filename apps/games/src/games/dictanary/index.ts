// Dictanary: the world's least helpful dictionary. Search any word and get a far-off,
// usually opposite, definition ("fire" -> "a cold solid").
// The word brain is in words.ts. When online, the real definition is fetched and flipped
// word by word (heat -> cold, large -> tiny); if that isn't silly enough, or the lookup
// fails or is slow, the offline generator answers instead, so every word gets something.
import './style.css';
import type { GameModule } from '../types';
import { together, type Together } from '../../net/together';
import { clean, define, flipText, RANDOM_WORDS, type Entry } from './words';

const RECENT_KEY = 'dictanary.recent';
const COUNT_KEY = 'dictanary.count';
const LOOKUP_MS = 2500;

const POS_COLOR: Record<string, string> = {
  noun: '#4fa3ff', verb: '#ff7a59', adjective: '#4cc77a', adverb: '#b47aff', interjection: '#ffb020',
};
const STAMP: Record<Entry['source'], string> = {
  classic: '⭐ Classic',
  opposite: '🔄 Opposite',
  flipped: '🔄 Flipped',
  'made-up': '🤪 Made up',
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A silly "how to say it": the word backwards, in capitals. */
const sayIt = (w: string) => w.replace(/[^a-z]/g, '').split('').reverse().join('').toUpperCase() || '???';

const BOOK_SVG = `<svg viewBox="0 0 120 80" aria-hidden="true">
  <path d="M10 18Q34 8 60 18V72Q34 62 10 72Z" fill="#fff8e6" stroke="#2b1d4a" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M110 18Q86 8 60 18V72Q86 62 110 72Z" fill="#fffdf4" stroke="#2b1d4a" stroke-width="3.5" stroke-linejoin="round"/>
  <g stroke="#9ec9ff" stroke-width="2"><path d="M18 30Q34 24 52 30M18 40Q34 34 52 40M18 50Q34 44 52 50M68 30Q86 24 102 30M68 40Q86 34 102 40M68 50Q86 44 102 50"/></g>
  <path d="M24 22V66" stroke="#ff8a8a" stroke-width="1.5"/>
  <circle cx="92" cy="58" r="9" fill="#ffe066" stroke="#2b1d4a" stroke-width="3"/><path d="M98 64L106 72" stroke="#2b1d4a" stroke-width="4" stroke-linecap="round"/>
</svg>`;

type Saved = { recent: string[]; count: number };
function load(): Saved {
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return { recent: Array.isArray(recent) ? recent.filter((x) => typeof x === 'string').slice(0, 12) : [], count: Number(localStorage.getItem(COUNT_KEY)) || 0 };
  } catch {
    return { recent: [], count: 0 };
  }
}

/** Real definitions, flipped. Cached per word; null means "use the offline generator". */
const online = new Map<string, Entry | null>();
async function lookupFlipped(word: string): Promise<Entry | null> {
  if (online.has(word)) return online.get(word)!;
  if (!/^[a-z]+$/.test(word) || typeof fetch !== 'function') return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LOOKUP_MS);
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`, { signal: ctrl.signal });
    if (!res.ok) { online.set(word, null); return null; }
    const data = await res.json();
    let best: { def: string; ex?: string; pos: string; swaps: number } | null = null;
    for (const entry of Array.isArray(data) ? data : []) {
      for (const m of entry?.meanings ?? []) {
        for (const d of m?.definitions ?? []) {
          if (typeof d?.definition !== 'string' || d.definition.length > 160) continue;
          const f = flipText(d.definition);
          // Prefer more swaps, then shorter definitions.
          if (!best || f.swaps > best.swaps || (f.swaps === best.swaps && f.text.length < best.def.length)) {
            best = { def: f.text, ex: typeof d.example === 'string' ? d.example : undefined, pos: String(m.partOfSpeech || 'noun'), swaps: f.swaps };
          }
        }
      }
    }
    // One swap in a long definition still reads like the real thing, so it needs two.
    if (!best || best.swaps < 2) { online.set(word, null); return null; }
    const local = define(word);
    const ex = best.ex ? flipText(best.ex) : null;
    const pos = (['noun', 'verb', 'adjective', 'adverb', 'interjection'].includes(best.pos) ? best.pos : 'noun') as Entry['pos'];
    const def = best.def.charAt(0).toUpperCase() + best.def.slice(1).replace(/[.;:,]?$/, '.');
    const result: Entry = { word, pos, def, example: ex && ex.swaps > 0 ? ex.text.charAt(0).toUpperCase() + ex.text.slice(1) : local.example, source: 'flipped' };
    online.set(word, result);
    return result;
  } catch {
    return null; // offline, blocked or too slow: not cached, so it can try again later
  } finally {
    clearTimeout(timer);
  }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Dictanary';
    root.innerHTML = `
      <div class="dn">
        <button class="dn-exit" data-b="exit" title="Back to games">✕</button>
        <header class="dn-head">
          <div class="dn-logo">${BOOK_SVG}</div>
          <h1>Dict<span>a</span>nary</h1>
          <p>The world's <s>most</s> least helpful dictionary</p>
        </header>
        <form class="dn-search" autocomplete="off">
          <input name="q" type="search" placeholder="Type any word…" aria-label="Word to look up" maxlength="30" enterkeyhint="search" autocapitalize="off" spellcheck="false">
          <button type="submit" class="dn-go" title="Look it up">🔍</button>
          <button type="button" class="dn-dice" data-b="random" title="Random word">🎲</button>
        </form>
        <article class="dn-page" aria-live="polite"></article>
        <div class="dn-recent"></div>
        <div class="dn-recent dn-friends"></div>
        <p class="dn-count"></p>
        <p class="dn-joke">Just for laughs: every meaning in here is wrong on purpose.</p>
      </div>`;
    const el = root.querySelector<HTMLElement>('.dn')!;
    const form = el.querySelector<HTMLFormElement>('.dn-search')!;
    const input = form.querySelector<HTMLInputElement>('input')!;
    const page = el.querySelector<HTMLElement>('.dn-page')!;
    const recentEl = el.querySelector<HTMLElement>('.dn-recent')!;
    const friendsEl = el.querySelector<HTMLElement>('.dn-friends')!;
    const countEl = el.querySelector<HTMLElement>('.dn-count')!;

    const saved = load();
    let current: Entry | null = null;
    let variant = 0;
    // Friends share one silly dictionary: see what they look up, and tap a word to be confused by it too.
    let looked = 0;
    let theirs: { w: string; name: string; color: string }[] = [];
    const friends: Together<object> = together(root, { game: 'dictanary', unit: ' 📖', onChange: (): void => friends.playing(true) });
    friends.playing(true);
    friends.listen<string>('word', (from, d) => {
      const w = clean(String(d ?? '')).slice(0, 30);
      if (!w) return;
      theirs = [{ w, name: from.name, color: from.color }, ...theirs.filter((x) => x.w !== w)].slice(0, 10);
      friendsEl.innerHTML = `<span>Friends looked up:</span>${theirs.map((x) => `<button class="dn-chip" data-w="${esc(x.w)}" style="border-color:${x.color}" title="${esc(x.name)}"><small>${esc(x.name)}</small> ${esc(x.w)}</button>`).join('')}`;
    });
    let token = 0; // ignores lookups that finish after a newer search

    function save() {
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(saved.recent));
        localStorage.setItem(COUNT_KEY, String(saved.count));
      } catch { /* private mode: fine */ }
    }

    function drawRecent() {
      recentEl.innerHTML = saved.recent.length
        ? `<span>Looked up:</span>${saved.recent.map((w) => `<button class="dn-chip" data-w="${esc(w)}">${esc(w)}</button>`).join('')}`
        : '';
      countEl.textContent = saved.count ? `You have been confused ${saved.count} time${saved.count === 1 ? '' : 's'}.` : '';
    }

    function welcome() {
      page.className = 'dn-page dn-welcome';
      page.innerHTML = `
        <p class="dn-hint">Look up any word and Dictanary will tell you <b>exactly</b> what it means.*</p>
        <p class="dn-try">Try: ${['fire', 'happy', 'sunflower', 'elephant'].map((w) => `<button class="dn-chip" data-w="${w}">${w}</button>`).join('')}</p>
        <p class="dn-small">*It will not.</p>`;
    }

    function draw(e: Entry) {
      current = e;
      page.className = 'dn-page';
      void page.offsetWidth; // restart the flip animation
      page.classList.add('flip');
      page.innerHTML = `
        <div class="dn-stamp">${STAMP[e.source]}</div>
        <h2 class="dn-word">${esc(e.word)}</h2>
        <div class="dn-meta">
          <span class="dn-say">said like: <b>${esc(sayIt(e.word))}</b></span>
          <span class="dn-pos" style="background:${POS_COLOR[e.pos] ?? '#999'}">${e.pos}</span>
        </div>
        <ol class="dn-defs"><li value="${variant + 1}">${esc(e.def)}</li></ol>
        <p class="dn-ex">“${esc(e.example)}”</p>
        <div class="dn-actions">
          <button class="dn-btn" data-b="another">🔄 Another meaning</button>
          <button class="dn-btn alt" data-b="speak">🔊 Read it</button>
        </div>`;
    }

    function loading(word: string) {
      page.className = 'dn-page dn-loading';
      page.innerHTML = `<h2 class="dn-word">${esc(word)}</h2><p class="dn-flipping"><span>📖</span> Flipping pages…</p>`;
    }

    async function search(raw: string) {
      const word = clean(raw);
      if (!word) { input.focus(); return; }
      input.value = word;
      input.blur(); // closes the phone keyboard so the page is visible
      variant = 0;
      const my = ++token;
      saved.recent = [word, ...saved.recent.filter((w) => w !== word)].slice(0, 12);
      saved.count++;
      friends.score(++looked);
      friends.send('word', word);
      save();
      drawRecent();

      const local = define(word, 0);
      if (local.source === 'classic') return draw(local);
      if (!online.has(word)) loading(word);
      const flipped = await lookupFlipped(word);
      if (my !== token) return;
      draw(flipped ?? local);
    }

    function another() {
      if (!current) return;
      const before = current.def;
      // Keep going until the meaning actually changes (made-up ones can repeat).
      let next: Entry;
      let tries = 0;
      do { variant++; next = define(current.word, variant); } while (next.def === before && ++tries < 12);
      draw(next);
    }

    function speak() {
      if (!current || !('speechSynthesis' in window)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(`${current.word}. ${current.pos}. ${current.def} For example: ${current.example}`);
      u.rate = 0.95;
      u.pitch = 1.15;
      speechSynthesis.speak(u);
    }

    form.addEventListener('submit', (e) => { e.preventDefault(); search(input.value); });
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      if (t.dataset.w) return void search(t.dataset.w);
      switch (t.dataset.b) {
        case 'exit': return onExit();
        case 'random': {
          const options = RANDOM_WORDS.filter((w) => w !== current?.word);
          return void search(options[Math.floor(Math.random() * options.length)]);
        }
        case 'another': return another();
        case 'speak': return speak();
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.activeElement !== input) onExit();
    };
    window.addEventListener('keydown', onKey);

    welcome();
    drawRecent();
    if (!matchMedia('(pointer: coarse)').matches) input.focus();

    return () => {
      token++;
      friends.close();
      window.removeEventListener('keydown', onKey);
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      root.innerHTML = '';
    };
  },
};

export default game;
