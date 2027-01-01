// Soft pops for the games that came without any sound: one when you press a button, a lower one anywhere else.
// The sound goes through the page's normal audio, so the volume in the 🧩 settings and the 🔊 button work on it.
const GAMES = new Set(['lifetime', 'pet-simulator', 'plaque-invader', 'tic-tac-toe']);

export interface TapSounds {
  /** Listens in one more page (a game that runs inside a frame). */
  watch: (d: Document) => void;
  stop: () => void;
}

export function tapSounds(id: string): TapSounds {
  if (!GAMES.has(id)) return { watch: () => {}, stop: () => {} };
  let audio: AudioContext | null = null;
  const pages: Document[] = [];
  const pop = (e: Event) => {
    const el = e.target as Element | null;
    if (el?.closest?.('.hub-sound, .mods-tab, .mods-layer')) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      const f = (el?.closest?.('button, a, [role=button], td, .cell') ? 520 : 300) * (0.94 + Math.random() * 0.12); // never quite the same twice
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.07);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.13);
    } catch { /* no sound on this device */ }
  };
  const watch = (d: Document) => { d.addEventListener('pointerdown', pop, true); pages.push(d); };
  watch(document);
  return {
    watch,
    stop: () => {
      for (const d of pages) d.removeEventListener('pointerdown', pop, true);
      void audio?.close();
    },
  };
}
