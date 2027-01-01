import type { GameModule } from '../types';
import { framedFriends } from '../../net/framed';

// Nest Raiders runs as its own page (public/nest-raiders.html) in a frame, like Football,
// so its page-wide styles, keys and game loop stay out of the hub and stop when the frame is removed.
/** One flying bird sends itself; whoever runs the match also sends the whole meadow in `g`, with every bird in `g.P` as [x, y, ...]. */
interface Meadow { x: number; y: number; g?: { P: number[][] } | null }
const mix = (a: Meadow, b: Meadow, f: number): Meadow => ({
  ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
  g: a.g && b.g ? { ...b.g, P: b.g.P.map((p, i) => { const q = a.g!.P[i] ?? p; return [q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f, ...p.slice(2)]; }) } : b.g,
});

const game: GameModule = {
  mount(root, { onExit }) {
    const frame = document.createElement('iframe');
    frame.src = './nest-raiders.html';
    frame.title = 'Nest Raiders';
    frame.allow = 'autoplay; fullscreen';
    frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#4f8f3a';
    // friends: the page itself draws them, see window.tg in public/nest-raiders.html
    const leave = framedFriends<Meadow>(root, frame, { game: 'nest-raiders', unit: ' 🥚', mix });
    root.appendChild(frame);
    const onMsg = (e: MessageEvent) => {
      if (e.source === frame.contentWindow && (e.data as { type?: string } | null)?.type === 'games:exit') onExit();
    };
    addEventListener('message', onMsg);
    frame.addEventListener('load', () => frame.contentWindow?.focus());
    return () => {
      leave();
      removeEventListener('message', onMsg);
      try { frame.contentWindow?.dispatchEvent(new Event('pagehide')); } catch { /* already gone */ }
      frame.remove();
    };
  },
};
export default game;
