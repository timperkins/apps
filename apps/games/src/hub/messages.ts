// Tim's handwritten page: "when search 32123 if you click on a player you can send a message that pops up
// (pauses their game) in big bubble letters and they have 2 min to go and send a message back (you type message)".
// A message is a messages/{id} document addressed to a device id from the 32123 list. Every open tab listens for
// its own; a new one pops up over whatever is open, holds the game still (like the Esc menu) and gives 2 minutes
// to type a reply, which pops up the same way on the sender's device. TTL clears them after a day.
import { addDoc, collection, onSnapshot, query, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { playerName } from './account';
import { holdGame, releaseGame } from './escmenu';
import { myDevice } from './presence';

export const TEXT_MAX = 120;
const REPLY_MS = 120_000;
/** Older messages than this aren't shown (the tab was closed when it came). */
const FRESH_MS = 3 * 60_000;
const SEEN_KEY = 'hub.msgSeen';

interface Msg { id: string; from: string; fromName: string; text: string }

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const myName = () => (playerName() ?? '').slice(0, 16);

/** Sends a message to a device; resolves when it's stored. */
export async function sendMessage(to: string, text: string, party?: string) {
  const t = text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, TEXT_MAX);
  if (!t) return;
  await addDoc(collection(db, 'messages'), {
    to,
    from: myDevice(),
    fromName: myName(),
    text: t,
    ...(party ? { party: party.slice(0, 40) } : {}),
    at: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 24 * 3600_000),
  });
}

// ---------- receiving ----------

let seen = new Set<string>();
try { seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { /* fine */ }
const queue: Msg[] = [];
let showing = false;

function markSeen(id: string) {
  seen.add(id);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-100))); } catch { /* private mode */ }
}

/** Listens for messages to this device (main.ts calls this once). */
export function startMessages() {
  const opened = Date.now();
  onSnapshot(query(collection(db, 'messages'), where('to', '==', myDevice())), (snap) => {
    snap.docChanges().forEach((ch) => {
      if (ch.type !== 'added' || seen.has(ch.doc.id)) return;
      const v = ch.doc.data({ serverTimestamps: 'estimate' });
      const at = (v.at as Timestamp | null)?.toMillis?.() ?? Date.now();
      markSeen(ch.doc.id);
      if (at < Math.min(opened, Date.now()) - FRESH_MS) return;
      // a Join from the 32123 list: come into their Party, no pop-up
      if (typeof v.party === 'string' && v.party) { void joinedBy(String(v.fromName ?? ''), v.party); return; }
      queue.push({ id: ch.doc.id, from: String(v.from ?? ''), fromName: String(v.fromName ?? ''), text: String(v.text ?? '') });
    });
    showNext();
  }, (err) => console.warn('[hub] listening for messages failed', err));
}

// ---------- Join (Tim: "on 32123 you can join and if one person goes in a game it should pull the other people") ----------

export interface JoinTarget { id: string; name: string; party: string }

/** Join someone from the 32123 list: end up in one Party with them, in pull mode, and tell their device. */
export async function joinPlayer(d: JoinTarget) {
  const p = await import('../party/core');
  const look = p.myLook();
  const name = playerName();
  if (!look.name.trim() && name) p.setLook({ ...look, name });
  const s = p.state();
  if (d.party && s.code !== d.party) {
    // they're already in a Party: go into theirs
    if (s.connected) p.leave();
    await p.join(d.party);
  } else if (!s.connected) await p.create();
  p.setPull(true);
  await sendMessage(d.id, 'joined you', p.state().code);
  p.toast(`🤝 You're with ${d.name}!`);
}

async function joinedBy(fromName: string, party: string) {
  const p = await import('../party/core');
  const look = p.myLook();
  const name = playerName();
  if (!look.name.trim() && name) p.setLook({ ...look, name });
  try {
    const s = p.state();
    if (s.code !== party) {
      if (s.connected) p.leave();
      await p.join(party);
    }
    p.setPull(true);
    p.toast(`🤝 ${fromName || 'Someone'} joined you!`);
    // in a game right now: bring them straight in
    p.bringToMyGame();
  } catch (err) {
    console.warn('[hub] joining a Party from the 32123 list failed', err);
  }
}

function showNext() {
  if (showing) return;
  const m = queue.shift();
  if (!m) return;
  showing = true;
  popUp(m, () => { showing = false; showNext(); });
}

/** The message in big bubble letters over everything, with 2 minutes to send one back. */
function popUp(m: Msg, done: () => void) {
  holdGame('msg');
  try { document.exitPointerLock?.(); } catch { /* no lock */ }
  const box = document.createElement('div');
  box.className = 'msg-dim';
  box.innerHTML = `<div class="msg-card" role="alertdialog" aria-label="Message from ${esc(m.fromName || 'someone')}">
    <div class="msg-from">💬 ${esc(m.fromName || 'Someone')}</div>
    <div class="msg-text">${esc(m.text)}</div>
    <form class="msg-reply">
      <input maxlength="${TEXT_MAX}" placeholder="Message back…" aria-label="Message back" autocomplete="off" enterkeyhint="send">
      <button class="hub-btn" type="submit">Send</button>
    </form>
    <div class="msg-foot"><span class="msg-time">⏳ 2:00</span><button class="hub-btn ghost small" type="button" data-a="close">▶ Keep playing</button></div>
  </div>`;
  const input = box.querySelector<HTMLInputElement>('input')!;
  const time = box.querySelector<HTMLElement>('.msg-time')!;
  const form = box.querySelector<HTMLFormElement>('form')!;
  const end = Date.now() + REPLY_MS;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(tick);
    box.remove();
    releaseGame('msg');
    done();
  };
  const tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    time.textContent = `⏳ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left <= 0) close();
  }, 250);
  // keys typed here never reach the game
  for (const type of ['keydown', 'keyup', 'keypress'] as const) box.addEventListener(type, (e) => e.stopPropagation());
  box.querySelector('[data-a="close"]')!.addEventListener('click', close);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || !m.from) return;
    input.disabled = true;
    sendMessage(m.from, text)
      .then(() => { time.textContent = '✅ Sent!'; clearInterval(tick); setTimeout(close, 900); })
      .catch((err) => { console.warn('[hub] sending a message failed', err); input.disabled = false; time.textContent = '😕 Couldn’t send. Try again.'; });
  });
  document.body.appendChild(box);
  input.focus();
}

// ---------- sending, from the 32123 list ----------

/** The box for typing a message to someone on the 32123 list. */
export function composeTo(to: string, name: string, where: string) {
  document.querySelector('.msg-compose')?.remove();
  const box = document.createElement('div');
  box.className = 'rules-dim msg-compose';
  box.innerHTML = `<form class="rules-card msg-compose-card" role="dialog" aria-label="Message ${esc(name)}">
    <button class="rules-x" type="button" data-a="close" aria-label="Close">✕</button>
    <h2>💬 ${esc(name)}</h2>
    ${where ? `<p class="msg-where">${esc(where)}</p>` : ''}
    <input maxlength="${TEXT_MAX}" placeholder="Your message" aria-label="Your message" autocomplete="off" enterkeyhint="send">
    <div class="msg-compose-btns"><button class="hub-btn" type="submit">Send</button></div>
    <p class="msg-status" hidden></p>
  </form>`;
  const form = box.querySelector<HTMLFormElement>('form')!;
  const input = form.querySelector('input')!;
  const status = form.querySelector<HTMLElement>('.msg-status')!;
  const close = () => box.remove();
  box.addEventListener('click', (e) => {
    if (e.target === box || (e.target as HTMLElement).closest('[data-a="close"]')) close();
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.disabled = true;
    status.hidden = false;
    status.textContent = 'Sending…';
    sendMessage(to, text)
      .then(() => { status.textContent = '✅ Sent! It pops up on their screen.'; setTimeout(close, 1400); })
      .catch((err) => { console.warn('[hub] sending a message failed', err); input.disabled = false; status.textContent = '😕 Couldn’t send. Check the internet.'; });
  });
  document.body.appendChild(box);
  input.focus();
}
