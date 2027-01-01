// Playing together in the games that run as their own page in a frame (public/*.html). The room, the 👥 button and the
// names live out here in the hub, and the page inside gets `window.tg` to use them:
//
//   tg.t                 the Together from net/together.ts (share, others, send, listen, score, playing...)
//   tg.nameTag, tg.drawBlocky, tg.lookOf   to draw friends on a 2D canvas
//
// The page hears a 'friends' event on its window when tg is there. Opened on its own, without the hub, there is no tg and
// the page is just the one-player game.
import { drawBlocky, lookOf } from '../hub/blocky';
import { nameTag, together, type TogetherOpts } from './together';

type Page = Window & { tg?: unknown };

export function framedFriends<S extends object>(root: HTMLElement, frame: HTMLIFrameElement, opts: TogetherOpts<S>) {
  const t = together<S>(root, { onChange: () => t.playing(true), ...opts });
  t.playing(true);
  const hand = () => {
    const page = frame.contentWindow as Page | null;
    if (!page) return;
    try {
      page.tg = { t, nameTag, drawBlocky, lookOf };
      page.dispatchEvent(new Event('friends'));
    } catch { /* not our page */ }
  };
  frame.addEventListener('load', hand);
  return () => { frame.removeEventListener('load', hand); t.close(); };
}
