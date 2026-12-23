// Games that make their own music tell the hub when it's really playing, so the hub's category music (music.ts)
// steps aside just for that time and fills in on their menus. Kept apart from music.ts so games stay light.
let playing = false;
let tell: (() => void) | null = null;

export const ownMusicPlaying = () => playing;

/** A game calls this with true when its own music starts and false when it stops. Fine to call every frame. */
export function ownMusic(on: boolean) {
  if (on === playing) return;
  playing = on;
  tell?.();
}

export function onOwnMusic(fn: () => void) {
  tell = fn;
}
