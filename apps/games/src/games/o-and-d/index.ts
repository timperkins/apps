// O&D lives in its own app at od.trom.dev (with its own mode for up to 4 players and saves).
// The hub shows it full screen in a frame, with a button back to the games.
import type { GameModule } from '../types';

export const OD_URL = 'https://od.trom.dev/';

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'O&D';
    root.innerHTML = `
      <div style="position:absolute;inset:0;background:#0e1420">
        <iframe src="${OD_URL}" title="O&amp;D" allow="autoplay; fullscreen; camera; clipboard-write"
          style="position:absolute;inset:0;width:100%;height:100%;border:0;display:block"></iframe>
        <button data-exit title="Back to games" style="position:absolute;left:50%;transform:translateX(-50%);top:max(6px,env(safe-area-inset-top));z-index:2;
          width:38px;height:38px;border-radius:12px;border:2px solid rgba(255,255,255,.35);background:rgba(10,14,28,.75);
          color:#fff;font:800 16px system-ui;cursor:pointer">✕</button>
      </div>`;
    const frame = root.querySelector<HTMLIFrameElement>('iframe')!;
    frame.addEventListener('load', () => frame.focus());
    root.querySelector<HTMLButtonElement>('[data-exit]')!.addEventListener('click', onExit);
    return () => {
      root.innerHTML = '';
    };
  },
};

export default game;
