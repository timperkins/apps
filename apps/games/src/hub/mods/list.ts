// The mods every game gets. Each game's own mods (stronger hero, endless ammo...) are in special.ts.
export interface Mod {
  id: string;
  icon: string;
  name: string;
  note: string;
  group: 'game' | 'help' | 'tricky' | 'look' | 'fun';
  /** Changes how strong or fast you are: rests while someone else is playing with you. */
  power?: boolean;
  /** Only one mod with the same `one` can be on. */
  one?: string;
}

export const GROUPS: Record<Mod['group'], string> = {
  game: '⭐ Just for this game',
  help: '💪 Helpers',
  tricky: '😈 Tricky',
  look: '🎨 New looks',
  fun: '🎉 Fun',
};

const m = (group: Mod['group'], id: string, icon: string, name: string, note: string, x: Partial<Mod> = {}): Mod => ({ id, icon, name, note, group, ...x });

export const MODS: Mod[] = [
  m('help', 'aim', '🎯', 'Aim assist', 'Pulls your aim toward the closest target.', { power: true }),
  m('help', 'rapid', '🔫', 'Rapid fire', 'Hold the button down and it clicks super fast.', { power: true }),
  m('help', 'autoclick', '🖱️', 'Auto clicker', 'Click a spot once and it keeps clicking there. Move away to stop.', { power: true }),
  m('help', 'autowalk', '🚶', 'Auto walk', 'Tap a move key once to keep going. Tap it again to stop.'),
  m('help', 'arrows', '⬆️', 'Arrow keys are WASD', 'Move with the arrow keys in games that use WASD.'),
  m('help', 'slow', '🐢', 'Slow motion', 'Everything runs at a bit over half speed.', { power: true, one: 'speed' }),
  m('help', 'crosshair', '➕', 'Big crosshair', 'A bright crosshair on your pointer that’s easy to see.'),
  m('help', 'fps', '📈', 'Speed meter', 'Shows how many pictures a second the game draws.'),
  m('help', 'clock', '⏱️', 'Play timer', 'Shows how long you’ve been playing.'),
  m('tricky', 'fast', '🐇', 'Fast', 'Everything runs one and a half times as fast.', { power: true, one: 'speed' }),
  m('tricky', 'hyper', '🚀', 'Hyper speed', 'Everything runs twice as fast. Good luck!', { power: true, one: 'speed' }),
  m('tricky', 'pulse', '💓', 'Speed waves', 'The game keeps speeding up and slowing down.', { power: true, one: 'speed' }),
  m('tricky', 'mirror', '🪞', 'Mirror world', 'Left is right and right is left.'),
  m('tricky', 'upside', '🙃', 'Upside down', 'The whole game is flipped over.'),
  m('tricky', 'reverse', '🔄', 'Backwards keys', 'Left goes right and up goes down.'),
  m('tricky', 'flashlight', '🔦', 'Flashlight', 'You can only see near your pointer.'),
  m('tricky', 'wobble', '🌊', 'Wobbly world', 'The world rocks like a boat.'),
  m('tricky', 'blink', '💡', 'Lights out', 'Every few seconds the lights go off for a moment.'),
  m('look', 'retro', '👾', 'Retro pixels', 'Big chunky pixels, like an old video game.', { one: 'px' }),
  m('look', 'crt', '📺', 'Old TV', 'Lines and curved dark edges, like an old TV.'),
  m('look', 'movie', '🎞️', 'Old movie', 'Brown and grainy, like a movie from long ago.', { one: 'tint' }),
  m('look', 'mono', '⚫', 'Black and white', 'No colors at all.', { one: 'tint' }),
  m('look', 'neon', '💜', 'Neon', 'Super bright glowing colors.', { one: 'tint' }),
  m('look', 'rainbow', '🌈', 'Rainbow', 'All the colors slowly change.', { one: 'tint' }),
  m('look', 'night', '🟢', 'Night vision', 'Green, like spy goggles.', { one: 'tint' }),
  m('look', 'negative', '🔳', 'Opposite colors', 'Light is dark and dark is light.', { one: 'tint' }),
  m('look', 'sunset', '🌅', 'Sunset', 'Warm golden light.', { one: 'tint' }),
  m('look', 'dream', '☁️', 'Dreamy', 'Soft, glowing and pastel.', { one: 'tint' }),
  m('look', 'comic', '💥', 'Comic book', 'Bold colors with comic dots.'),
  m('fun', 'buddy', '🧍', 'Buddy', 'Your My Character runs after your pointer.'),
  m('fun', 'confetti', '🎊', 'Confetti clicks', 'Every click pops confetti.'),
  m('fun', 'trail', '✨', 'Sparkle trail', 'Sparkles follow your pointer.'),
  m('fun', 'shake', '📳', 'Screen shake', 'Clicks and jumps shake the screen.'),
  m('fun', 'fireworks', '🎆', 'Fireworks', 'Fireworks go off behind the action.'),
  m('fun', 'snow', '❄️', 'Snow', 'Snow falls over the game.', { one: 'sky' }),
  m('fun', 'rain', '🌧️', 'Rain', 'Rain falls over the game.', { one: 'sky' }),
  m('fun', 'petals', '🌸', 'Flower petals', 'Petals float by.', { one: 'sky' }),
  m('fun', 'disco', '🪩', 'Disco lights', 'Colored lights sweep around.'),
  m('fun', 'boop', '🔊', 'Silly sounds', 'Every click and key makes a boop.'),
  m('fun', 'combo', '🔥', 'Combo counter', 'Counts how many clicks and keys you do in a row.'),
];
