import type { GameModule } from '../types';

// Darkness Rising runs as its own page (public/darkness-rising.html, three.js from a CDN) in a frame, like Space Defender,
// so its page-wide styles, keys and game loop stay out of the hub and stop when the frame is removed.
const game: GameModule = {
  mount(root, { onExit }) {
    const frame = document.createElement('iframe');
    frame.src = './darkness-rising.html';
    frame.title = 'Darkness Rising';
    frame.allow = 'autoplay; fullscreen';
    frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#0b0810';
    root.appendChild(frame);
    const onMsg = (e: MessageEvent) => {
      if (e.source === frame.contentWindow && (e.data as { type?: string } | null)?.type === 'games:exit') onExit();
    };
    addEventListener('message', onMsg);
    frame.addEventListener('load', () => frame.contentWindow?.focus());
    return () => {
      removeEventListener('message', onMsg);
      try { frame.contentWindow?.dispatchEvent(new Event('pagehide')); } catch { /* already gone */ }
      frame.remove();
    };
  },
};
export default game;
