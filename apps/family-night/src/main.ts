import './style.css';
import { archieAt, drawArchie, DURATION, finished, resting, TURN, wheelAt } from './archie';
import { MYSTERY_JOBS, PEOPLE } from './jobs';
import { closeReveal, reveal } from './reveal';
import * as sound from './sound';
import { canRespin, mysteryPerson, respin, turn, turnedRecently, undo, type WheelState } from './state';
import { openStore, sameWeek, type Access, type Store } from './store';
import { rosterHtml, setWheel, wheelSvg } from './wheel';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `<main class="locked">
  <header><h1>Family Night</h1><p class="when" aria-live="polite">Getting the wheel…</p></header>
  <div class="gate" hidden><p></p><button class="google">Sign in with Google</button></div>
  <div class="wheel">${wheelSvg()}</div>
  <div class="controls">
    <button class="big" disabled><span>Turn the wheel!</span></button>
    <div class="ask" hidden><p></p><div><button class="yes">Turn it again</button><button class="no">Leave it</button></div></div>
  </div>
  <ul class="roster"></ul>
  <footer><button class="again" hidden>Respin the mystery job</button><button class="undo" hidden>Undo last turn</button><button class="mute"></button><button class="leave">Sign out</button></footer>
</main>`;

const $ = <T extends Element = HTMLElement>(s: string) => app.querySelector<T>(s)!;
const svg = $<SVGSVGElement>('.stage');
const archie = $<SVGGElement>('.archie');
const big = $<HTMLButtonElement>('.big');
const ask = $('.ask');
const when = $('.when');
const undoBtn = $<HTMLButtonElement>('.undo');
const againBtn = $<HTMLButtonElement>('.again');
const muteBtn = $('.mute');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let store: Store;
/** What the screen shows. `latest` can be ahead of it while Archie is working. */
let shown: WheelState | null = null;
let latest: WheelState | null = null;
let busy = false;
let skip = false;
let turning = false;
/** When Archie finished the last turn, to keep catching their breath for a while. */
let doneAt = -Infinity;

function paint(s: WheelState, hideMystery = false): void {
  const job = s.mystery >= 0 && !hideMystery ? MYSTERY_JOBS[s.mystery] : null;
  $('.roster').innerHTML = rosterHtml(s.turns, job && { title: job[0], duty: job[1] });
  setWheel(svg, s.turns * TURN);
  when.textContent = s.turnedAt
    ? `Jobs for ${new Date(s.turnedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`
    : 'Push the button to get Archie started.';
  undoBtn.hidden = !s.prev || hideMystery;
  againBtn.hidden = !canRespin(s) || hideMystery;
}

function setBusy(on: boolean): void {
  busy = on;
  document.body.classList.toggle('busy', on);
  $('.big span').textContent = on ? 'Skip' : 'Turn the wheel!';
  big.classList.toggle('skip', on);
  undoBtn.disabled = againBtn.disabled = on;
}

function animateTurn(from: number): Promise<void> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let creaked = 0;
    let said = '';
    const frame = (now: number) => {
      const t = skip ? DURATION : (now - t0) / 1000;
      const deg = wheelAt(t);
      setWheel(svg, from * TURN + deg);
      const pose = archieAt(t);
      drawArchie(archie, pose, t);
      if (Math.abs(deg - creaked) > 1.6) {
        creaked = deg;
        sound.creak();
      }
      if (pose.says !== said) {
        said = pose.says;
        if (pose.mood === 'strain' && said) sound.grunt();
      }
      if (t < DURATION) requestAnimationFrame(frame);
      else {
        sound.clunk();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

/**
 * Brings the screen up to `latest`: the full show for one turn forward, a new
 * reveal for a respin, and straight there for anything else.
 */
async function catchUp(): Promise<void> {
  if (busy || !latest) return;
  const next = latest;
  const turned = shown?.turns === next.turns - 1;
  const respun = shown?.turns === next.turns && !!next.respun && !shown.respun;
  if (shown && (turned || respun)) {
    skip = false;
    setBusy(true);
    ask.hidden = true;
    if (turned) {
      turning = true;
      if (!calm.matches) await animateTurn(shown.turns);
      turning = false;
      doneAt = performance.now();
    }
    shown = next;
    paint(next, true);
    await reveal(PEOPLE[mysteryPerson(next.turns)], next.mystery, calm.matches, !!next.respun, canRespin(next) ? () => save(respin) : null);
    paint(next);
    setBusy(false);
    // Another device may have moved the wheel meanwhile.
    if (latest !== next) void catchUp();
  } else {
    shown = next;
    ask.hidden = true;
    big.hidden = false;
    paint(next);
  }
  big.disabled = false;
}

function trouble(e: unknown): void {
  console.error(e);
  when.textContent = 'Can’t reach the wheel. Check the internet connection, then reload.';
}

/** Shows the wheel to the family, and a sign-in button to everyone else. */
function gate(a: Access): void {
  const locked = a.status !== 'in';
  $('main').classList.toggle('locked', locked);
  $('.gate').hidden = !locked;
  if (!locked) return;
  closeReveal();
  when.textContent = '';
  $('.gate p').textContent = a.status === 'denied' ? `${a.email} isn’t on the Family Night list. Try another account.` : 'Sign in to see this week’s jobs.';
}

async function save(change: (s: WheelState) => WheelState): Promise<void> {
  if (!shown) return;
  big.disabled = true;
  try {
    await store.update(shown, change);
  } catch (e) {
    trouble(e);
  }
  big.disabled = false;
}

const go = () => save((s) => turn(s, Date.now()));

function showAsk(on: boolean): void {
  ask.hidden = !on;
  big.hidden = on;
  if (on) $<HTMLButtonElement>('.no').focus();
}

big.onclick = () => {
  sound.unlock();
  if (busy) {
    skip = true;
    return;
  }
  sound.push();
  if (shown && turnedRecently(shown, Date.now())) {
    const day = new Date(shown.turnedAt);
    const today = day.toDateString() === new Date().toDateString();
    $('.ask p').textContent = `Archie already turned it ${today ? 'today' : `on ${day.toLocaleDateString(undefined, { weekday: 'long' })}`}. Turn it again?`;
    showAsk(true);
  } else void go();
};
$<HTMLButtonElement>('.yes').onclick = () => {
  showAsk(false);
  void go();
};
$<HTMLButtonElement>('.no').onclick = () => {
  showAsk(false);
  big.focus();
};
undoBtn.onclick = () => void save(undo);
againBtn.onclick = () => {
  sound.unlock();
  void save(respin);
};
$<HTMLButtonElement>('.google').onclick = () => {
  store.signIn().catch((e: unknown) => {
    console.error(e);
    $('.gate p').textContent = 'Google sign-in didn’t work. Please try again.';
  });
};
// Reloading clears the wheel from the page as well.
$<HTMLButtonElement>('.leave').onclick = () => void store.signOut().then(() => location.reload());
const showMute = () => (muteBtn.textContent = sound.isMuted() ? 'Sound is off' : 'Sound is on');
muteBtn.onclick = () => {
  sound.toggleMute();
  showMute();
};
showMute();

// Between turns Archie just stands there breathing, or sits for a while after a turn.
(function idle(now: number) {
  if (!turning) drawArchie(archie, now - doneAt < 60_000 ? finished(now / 1000) : resting(calm.matches ? 0 : now / 1000), now / 1000);
  requestAnimationFrame(idle);
})(performance.now());

openStore()
  .then((s) => {
    store = s;
    s.watch((state) => {
      latest = state;
      // A respin or undo from any device replaces the badge that's up.
      if (busy && shown && !turning && !sameWeek(state, shown)) closeReveal();
      void catchUp();
    }, gate, trouble);
  })
  .catch(trouble);
