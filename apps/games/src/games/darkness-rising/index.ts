import type { GameModule } from '../types';
import { framedFriends } from '../../net/framed';

// Darkness Rising runs as its own page (public/darkness-rising.html, three.js from a CDN) in a frame, like Space Defender,
// so its page-wide styles, keys and game loop stay out of the hub and stop when the frame is removed.
const game: GameModule = {
  mount(root, { onExit }) {
    const frame = document.createElement('iframe');
    frame.src = './darkness-rising.html';
    frame.title = 'Darkness Rising';
    frame.allow = 'autoplay; fullscreen';
    frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#0b0810';
    // friends: the page itself draws them, see window.tg in public/darkness-rising.html
    const leave = framedFriends<{ x: number; y: number; z: number }>(root, frame, { game: 'darkness-rising', unit: ' 👑', mix: (a, b, f) => ({ ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }) });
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
