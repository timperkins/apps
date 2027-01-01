// The mods every game gets. Tim: "in all games mods should be helpful", so every one of these makes a game easier to play,
// see or hear. Things that only change how a game looks are LOOKS, a list of their own that isn't called mods.
// Each game's own mods (stronger hero, endless ammo...) are in special.ts.
export interface Mod {
  id: string;
  icon: string;
  name: string;
  note: string;
  group: 'game' | 'play' | 'time' | 'see' | 'hear' | 'know' | 'adv' | 'look';
  /** Changes how strong or fast you are: rests while someone else is playing with you. */
  power?: boolean;
  /** Only one mod with the same `one` can be on. */
  one?: string;
  /** Only listed where it can help: with a keyboard, a picture to look closer at, controls to show, or power cards. */
  needs?: 'keyboard' | 'picture' | 'controls' | 'cards';
}

export const GROUPS: Record<Mod['group'], string> = {
  game: '⭐ Just for this game',
  play: '💪 Easier to play',
  time: '⏩ Speed',
  see: '👀 Easier to see',
  hear: '👂 Easier to hear',
  know: '💡 Good to know',
  adv: '🔥 Helpers for Advanced mode (turn it on at the top)',
  look: '🎨 Looks, just for show',
};

const m = (group: Mod['group'], id: string, icon: string, name: string, note: string, x: Partial<Mod> = {}): Mod => ({ id, icon, name, note, group, ...x });

export const MODS: Mod[] = [
  m('play', 'aim', '🎯', 'Aim assist', 'Pulls your aim toward the closest target.', { power: true }),
  m('play', 'rapid', '🔫', 'Rapid fire', 'Hold the button down and it clicks super fast.', { power: true }),
  m('play', 'autoclick', '🖱️', 'Auto clicker', 'Click once and it keeps clicking wherever your mouse is. Open this menu to stop.', { power: true }),
  m('play', 'autowalk', '🚶', 'Auto walk', 'Tap a move key once to keep going. Tap it again to stop.', { needs: 'keyboard' }),
  m('play', 'arrows', '⬆️', 'Arrow keys are WASD', 'Move with the arrow keys in games that use WASD.', { needs: 'keyboard', one: 'keys' }),
  m('play', 'wasd', '⌨️', 'WASD is arrow keys', 'Move with WASD in games that use the arrow keys.', { needs: 'keyboard', one: 'keys' }),
  m('play', 'autopause', '⏸️', 'Pause for me', 'Go somewhere else and the game waits with its menu open.'),
  m('play', 'awake', '🔆', 'Screen stays on', 'Your screen doesn’t go dark while you play.'),
  m('time', 'slow', '🐢', 'Slow motion', 'Runs at a bit over half speed, so you have more time.', { power: true, one: 'speed' }),
  m('time', 'snail', '🐌', 'Super slow motion', 'Runs at a third of the speed, for the really hard parts.', { power: true, one: 'speed' }),
  m('time', 'fast', '🐇', 'Fast forward', 'One and a half times as fast, for the slow parts.', { power: true, one: 'speed' }),
  m('time', 'hyper', '🚀', 'Super fast forward', 'Twice as fast: get rich or grown in half the time.', { power: true, one: 'speed' }),
  m('time', 'warmup', '🌤️', 'Easy start', 'After a pause the game starts slowly, so you can get ready.', { power: true }),
  m('see', 'crosshair', '➕', 'Big crosshair', 'A bright crosshair on your pointer that’s easy to see.'),
  m('see', 'magnify', '🔍', 'Magnifier', 'A little window that shows the spot you point at twice as big.', { needs: 'picture' }),
  m('see', 'bright', '🔦', 'Light in the dark', 'Makes dark places much easier to see.'),
  m('see', 'clear', '👓', 'Sharp glasses', 'Stronger colors, so things stand out more.'),
  m('see', 'colorhelp', '🦋', 'Red and green helper', 'For people who mix up red and green: makes them look different.'),
  m('see', 'easyeyes', '🌙', 'Easy on your eyes', 'Softer, warmer light for the evening.'),
  m('see', 'smooth', '🧈', 'Run smoother', 'A simpler picture, so slow phones and computers keep up. It’s smoothest the next time you open the game.'),
  m('hear', 'loud', '📢', 'Hear everything', 'Quiet sounds get louder and loud ones don’t hurt.', { one: 'sound' }),
  m('hear', 'soft', '🧸', 'Soft sounds', 'Takes the sharp, squeaky part out of the sounds.', { one: 'sound' }),
  m('hear', 'seesound', '👁️', 'See the sounds', 'The edge glows on the side a sound comes from.'),
  m('know', 'goal', '🏁', 'Goal reminder', 'Tells you how to win when you start, and again now and then.'),
  m('know', 'tips', '💬', 'Helpful tips', 'Shows a tip about this game every half a minute.'),
  m('know', 'keys', '🎮', 'Show the controls', 'Keeps a little list of what the buttons do on the screen.', { needs: 'controls' }),
  m('know', 'clock', '⏱️', 'Play timer', 'Shows how long you’ve been playing.'),
  m('know', 'time', '🕒', 'What time is it?', 'Shows the real time, so you’re never late for dinner.'),
  m('know', 'break', '🥤', 'Break buddy', 'Reminds you to rest your eyes and drink something every 20 minutes.'),
  m('know', 'fps', '📈', 'Speed meter', 'Shows how many pictures a second the game draws, so you know why it feels slow.'),
  m('adv', 'xp2', '⭐', 'Double XP', 'You level up twice as fast.'),
  m('adv', 'easymissions', '✅', 'Short missions', 'Missions ask for half as much.'),
  m('adv', 'often', '🎉', 'More surprises', 'Double XP, speed rushes and presents come twice as often.'),
  m('adv', 'long', '⏳', 'Longer surprises', 'Double XP and speed rushes last twice as long.'),
  m('adv', 'catcher', '🎁', 'Present catcher', 'Presents that float by open by themselves.'),
  m('adv', 'fourth', '🃏', 'One more card', 'Pick a power card from four instead of three.', { needs: 'cards' }),
  m('adv', 'twocards', '👯', 'Double cards', 'Every power card you pick counts twice.', { needs: 'cards' }),
];

/** Only for show: they don't help, and they never get in your way. */
export const LOOKS: Mod[] = [
  m('look', 'retro', '👾', 'Retro pixels', 'Big chunky pixels, like an old video game.', { one: 'px' }),
  m('look', 'crt', '📺', 'Old TV', 'Lines and curved dark edges, like an old TV.'),
  m('look', 'movie', '🎞️', 'Old movie', 'Brown and grainy, like a movie from long ago.', { one: 'tint' }),
  m('look', 'mono', '⚫', 'Black and white', 'No colors at all.', { one: 'tint' }),
  m('look', 'neon', '💜', 'Neon', 'Super bright glowing colors.', { one: 'tint' }),
  m('look', 'rainbow', '🌈', 'Rainbow', 'All the colors slowly change.', { one: 'tint' }),
  m('look', 'sunset', '🌅', 'Sunset', 'Warm golden light.', { one: 'tint' }),
  m('look', 'dream', '☁️', 'Dreamy', 'Soft, glowing and pastel.', { one: 'tint' }),
  m('look', 'comic', '💥', 'Comic book', 'Bold colors with comic dots.'),
  m('look', 'buddy', '🧍', 'Buddy', 'Your My Character runs after your pointer.'),
  m('look', 'confetti', '🎊', 'Confetti clicks', 'Every click pops confetti.'),
  m('look', 'trail', '✨', 'Sparkle trail', 'Sparkles follow your pointer.'),
  m('look', 'fireworks', '🎆', 'Fireworks', 'Fireworks go off behind the action.'),
  m('look', 'snow', '❄️', 'Snow', 'Snow falls over the game.', { one: 'sky' }),
  m('look', 'rain', '🌧️', 'Rain', 'Rain falls over the game.', { one: 'sky' }),
  m('look', 'petals', '🌸', 'Flower petals', 'Petals float by.', { one: 'sky' }),
  m('look', 'disco', '🪩', 'Disco lights', 'Colored lights sweep around.'),
];
