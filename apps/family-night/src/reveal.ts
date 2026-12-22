import { MYSTERY_JOBS } from './jobs';
import * as sound from './sound';

const SPIN = 5200;
const ROWS = 34;
const COLORS = ['#ffab40', '#009688', '#a5d6a7', '#ff7043', '#ffc107'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function confetti(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!;
  const w = (canvas.width = innerWidth);
  const h = (canvas.height = innerHeight);
  const bits = Array.from({ length: 170 }, (_, i) => {
    const left = i % 2 === 0;
    return {
      x: left ? 0 : w, y: h * 0.75, vx: (left ? 1 : -1) * (0.2 + Math.random()) * w * 0.75, vy: -(0.5 + Math.random() * 0.8) * h * 1.15,
      r: Math.random() * 6, s: 7 + Math.random() * 8, c: COLORS[i % COLORS.length],
    };
  });
  const t0 = performance.now();
  let last = t0;
  const frame = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vx *= 1 - 1.1 * dt;
      b.vy += h * 1.1 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += dt * 7;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.scale(1, Math.cos(b.r * 1.7));
      g.fillStyle = b.c;
      g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66);
      g.restore();
    }
    if (canvas.isConnected && now - t0 < 5000) requestAnimationFrame(frame);
    else g.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(frame);
}

let open: HTMLDialogElement | null = null;
/** Closes the reveal if it's up, for when this week's mystery job changes on another device. */
export const closeReveal = () => open?.close();

/**
 * Spins the mystery jobs past like a slot machine, then hands over an official badge.
 * `respin` is set when the person may still turn the job down; it resolves once that's saved.
 */
export async function reveal(person: string, mystery: number, calm: boolean, again: boolean, respin: (() => Promise<void>) | null): Promise<void> {
  const [title, duty] = MYSTERY_JOBS[mystery];
  const back = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.className = 'reveal';
  const others = Array.from({ length: ROWS - 1 }, (_, i) => MYSTERY_JOBS[(mystery + 1 + ((i * 17) % (MYSTERY_JOBS.length - 1))) % MYSTERY_JOBS.length][0]);
  const rows = [...others.slice(0, -1), title, others[others.length - 1]];
  dialog.innerHTML = `<canvas aria-hidden="true"></canvas>
    <div class="machine"><h2>${person}, your ${again ? 'new ' : ''}mystery job is…</h2>
      <div class="window" aria-hidden="true"><ol>${rows.map((r) => `<li>${r}</li>`).join('')}</ol></div></div>
    <div class="badge" hidden>
      <span class="strap" aria-hidden="true"></span>
      <p class="org">Family Night staff</p>
      <p class="holder">${person}</p>
      <h2 tabindex="-1">${title}</h2>
      <p class="duty">${duty}</p>
      <div class="choices"><button class="accept">I accept!</button>${respin ? '<button class="respin">Spin again</button>' : ''}</div>
      ${respin ? '<p class="org">You only get one respin.</p>' : again ? '<p class="org">No more respins. This one’s yours!</p>' : ''}
    </div>`;
  document.body.append(dialog);
  open = dialog;
  dialog.showModal();
  const machine = dialog.querySelector<HTMLElement>('.machine')!;
  const badge = dialog.querySelector<HTMLElement>('.badge')!;
  let closed = false;
  const done = new Promise<void>((resolve) =>
    dialog.addEventListener('close', () => {
      closed = true;
      open = null;
      dialog.remove();
      back?.focus();
      resolve();
    }),
  );
  badge.querySelector<HTMLButtonElement>('.accept')!.onclick = () => dialog.close();
  const respinBtn = badge.querySelector<HTMLButtonElement>('.respin');
  if (respinBtn && respin)
    respinBtn.onclick = async () => {
      respinBtn.disabled = true;
      sound.push();
      await respin();
      respinBtn.disabled = false;
    };

  if (!calm) {
    const list = dialog.querySelector<HTMLElement>('ol')!;
    const row = list.firstElementChild!.getBoundingClientRect().height;
    const end = rows.length - 2;
    let skip = false;
    machine.onclick = () => (skip = true);
    await new Promise<void>((resolve) => {
      const t0 = performance.now();
      let seen = 1;
      let drummed = 0;
      const frame = (now: number) => {
        const k = skip ? 1 : Math.min(1, (now - t0) / SPIN);
        // Quick at first, then slower and slower until the last one clicks in.
        const at = 1 + (end - 1) * (1 - (1 - k) ** 3.2);
        list.style.transform = `translateY(${-(at - 1) * row}px)`;
        if (Math.round(at) !== seen) {
          seen = Math.round(at);
          sound.tick();
        }
        if (now - drummed > 75) {
          drummed = now;
          sound.drum();
        }
        if (k < 1 && !closed) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    if (closed) return done;
    machine.classList.add('won');
    sound.clunk();
    await sleep(skip ? 250 : 900);
    if (closed) return done;
  }
  machine.hidden = true;
  badge.hidden = false;
  badge.querySelector('h2')!.focus();
  sound.fanfare();
  if (!calm) confetti(dialog.querySelector('canvas')!);
  return done;
}
