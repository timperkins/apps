// Passcode screen in front of the game list. It is a kid-proof gate, not real
// security: the code ships in the page and the games' own URLs stay open.
//
// - The right code unlocks the list for this tab (sessionStorage), so a new
//   visit asks again.
// - Three wrong tries lock the screen for LOCK_MS (localStorage, so reloading
//   doesn't skip it). The lock clears by itself after that.

const CODE = '123456789';
const MAX_TRIES = 3;
const LOCK_MS = 5 * 60 * 1000;

const UNLOCKED_KEY = 'rog-unlocked';
const LOCK_KEY = 'rog-locked-until';
const TRIES_KEY = 'rog-wrong-tries';

function lockedUntil(): number {
  const t = Number(localStorage.getItem(LOCK_KEY) || 0);
  if (t && t <= Date.now()) {
    localStorage.removeItem(LOCK_KEY);
    sessionStorage.removeItem(TRIES_KEY);
    return 0;
  }
  return t;
}

export function runGate(onUnlock: () => void): void {
  if (sessionStorage.getItem(UNLOCKED_KEY) === '1') {
    onUnlock();
    return;
  }

  const gate = document.querySelector<HTMLElement>('#gate')!;
  const msg = document.querySelector<HTMLElement>('#gate-msg')!;
  const dots = document.querySelector<HTMLElement>('#gate-dots')!;
  const keypad = document.querySelector<HTMLElement>('#keypad')!;
  gate.hidden = false;

  let entry = '';
  let timer = 0;

  function renderDots(): void {
    dots.textContent = '';
    for (let i = 0; i < CODE.length; i++) {
      const d = document.createElement('span');
      d.className = i < entry.length ? 'dot on' : 'dot';
      dots.append(d);
    }
  }

  function showLocked(): void {
    gate.classList.add('locked');
    keypad.hidden = true;
    dots.hidden = true;
    const tick = () => {
      const until = lockedUntil();
      if (!until) {
        clearInterval(timer);
        gate.classList.remove('locked');
        keypad.hidden = false;
        dots.hidden = false;
        msg.textContent = 'Type the code to get on';
        entry = '';
        renderDots();
        return;
      }
      const secs = Math.ceil((until - Date.now()) / 1000);
      const m = Math.floor(secs / 60);
      const s = String(secs % 60).padStart(2, '0');
      msg.textContent = `Wrong code 3 times. You can't get on. Try again in ${m}:${s}`;
    };
    tick();
    timer = window.setInterval(tick, 1000);
  }

  function check(): void {
    if (entry === CODE) {
      sessionStorage.setItem(UNLOCKED_KEY, '1');
      sessionStorage.removeItem(TRIES_KEY);
      gate.hidden = true;
      onUnlock();
      return;
    }
    const tries = Number(sessionStorage.getItem(TRIES_KEY) || 0) + 1;
    entry = '';
    if (tries >= MAX_TRIES) {
      sessionStorage.removeItem(TRIES_KEY);
      localStorage.setItem(LOCK_KEY, String(Date.now() + LOCK_MS));
      showLocked();
      return;
    }
    sessionStorage.setItem(TRIES_KEY, String(tries));
    const left = MAX_TRIES - tries;
    msg.textContent = `Wrong code! ${left} ${left === 1 ? 'try' : 'tries'} left`;
    gate.classList.remove('shake');
    void gate.offsetWidth;
    gate.classList.add('shake');
    renderDots();
  }

  function press(key: string): void {
    if (lockedUntil()) return;
    if (key === '⌫') {
      entry = entry.slice(0, -1);
    } else if (entry.length < CODE.length) {
      entry += key;
    }
    renderDots();
    if (entry.length === CODE.length) window.setTimeout(check, 150);
  }

  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = key ? 'key' : 'key blank';
    b.textContent = key;
    if (key === '⌫') b.setAttribute('aria-label', 'Delete');
    if (!key) b.disabled = true;
    else b.addEventListener('click', () => press(key));
    keypad.append(b);
  }

  document.addEventListener('keydown', (e) => {
    if (gate.hidden) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('⌫');
  });

  renderDots();
  if (lockedUntil()) showLocked();
}
