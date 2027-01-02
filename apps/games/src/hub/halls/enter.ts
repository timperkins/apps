// After you go through a portal: presses the game's own menu buttons for you (see choices.ts for what a step looks like).

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PRESSABLE = 'button, [role=button], a, .btn';

/** The game's page, and the page inside its frame if it has one. */
function pages(root: HTMLElement): ParentNode[] {
  const all: ParentNode[] = [root];
  for (const f of Array.from(root.querySelectorAll('iframe'))) try { if (f.contentDocument?.body) all.push(f.contentDocument.body); } catch { /* another site's page */ }
  return all;
}

function open(el: HTMLElement) {
  if (!el.getClientRects().length || (el as HTMLButtonElement).disabled || el.classList.contains('locked') || (el.textContent ?? '').trim().startsWith('🔒')) return false;
  return el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : true;
}

function find(root: HTMLElement, step: string): HTMLElement | null {
  for (let one of step.replace(/^\?/, '').split('||')) {
    const last = one.startsWith('last:');
    if (last) one = one.slice(5);
    const data = /^([\w-]+)=(.*)$/.exec(one), words = one.startsWith('~') ? one.slice(1) : null;
    for (const p of pages(root)) {
      let hits = Array.from(p.querySelectorAll<HTMLElement>(words !== null ? PRESSABLE : data ? `[data-${data[1]}="${data[2]}"]` : one));
      if (words !== null) hits = hits.filter((b) => (b.textContent ?? '').includes(words));
      hits = hits.filter(open);
      if (hits.length) return hits[last ? hits.length - 1 : 0];
    }
  }
  return null;
}

/** Presses the steps one after the other. False when a button never showed up: then the game's menu is just there to use. */
export async function pressSteps(root: HTMLElement, steps: string[], gone: () => boolean): Promise<boolean> {
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i], maybe = step.startsWith('?');
    // one that may not be there is looked for once the button after it is, or after a moment when it's the last one
    const next = maybe ? steps.slice(i + 1).find((s) => !s.startsWith('?')) : step;
    const until = performance.now() + (next ? 12_000 : 2500);
    let b: HTMLElement | null = null;
    while (!gone()) {
      b = find(root, step);
      if (b || (maybe && next && find(root, next)) || performance.now() > until) break;
      await wait(60);
    }
    if (gone()) return true;
    if (b) { b.click(); await wait(30); } else if (!maybe) return false;
  }
  return true;
}
