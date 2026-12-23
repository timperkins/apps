// A small 🔊 button on the left edge for the games that have sounds but no sound button of their own.
// It turns that game's volume down to nothing and back, the same volume as in the 🧩 settings.
import { onMods, setSetting, settings } from './mods/state';
import { onTap } from './mods/tap';

const GAMES = new Set([
  'build-royale', 'ctf', 'ship-wars', 'zomby-defender', 'zombie-invasion', 'war', 'battle', 'mine', 'stick-man-wars',
  'darkness-rising', 'football', 'boing-up', 'beat-bop', 'popcorn', 'being-santa', 'deep-sneak',
  'hide-and-seek', 'escape-the-room', 'coin-flip',
  'lifetime', 'pet-simulator', 'plaque-invader', 'tic-tac-toe', // their sounds are in tapsounds.ts
]);

/** Shows the button for a game that needs it. Call what it returns when the game closes. */
export function soundButton(id: string): () => void {
  if (!GAMES.has(id)) return () => {};
  const b = document.createElement('button');
  b.className = 'hub-sound';
  let back = settings().volume || 100; // what to go back to after muting
  const draw = () => {
    const on = settings().volume > 0;
    if (on) back = settings().volume;
    b.textContent = on ? '🔊' : '🔇';
    b.title = on ? 'Turn the sound off' : 'Turn the sound on';
    b.setAttribute('aria-label', b.title);
  };
  draw();
  onTap(b, () => { b.blur(); setSetting('volume', settings().volume > 0 ? 0 : back); });
  const off = onMods(draw);
  document.body.appendChild(b);
  return () => { off(); b.remove(); };
}
