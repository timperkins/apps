// Things the new hires steal from the rival daycare each night. Every item is shared by the
// whole team, and stealing one again stacks it, up to MAX_LEVEL.

export const ITEMS = {
  warmer: {
    name: 'Bottle Warmer 3000',
    emoji: '🔥',
    desc: 'Wider "just right" zone and less sneaky after-heat when making bottles.',
  },
  rocker: { name: 'Robo-Rocker Arm', emoji: '🦾', desc: 'Rocking soothes and puts babies to sleep 40% faster.' },
  machine: { name: 'Answering Machine', emoji: '📠', desc: 'The phone rings less often and calls go quicker.' },
  genie: { name: 'Turbo Diaper Genie', emoji: '🧷', desc: 'Diaper changes go twice as fast.' },
  roomba: { name: 'Mop-Bot', emoji: '🤖', desc: 'A little robot wanders over and cleans up messes by itself.' },
  skates: { name: 'Roller Skates', emoji: '🛼', desc: 'Everyone moves 18% faster.' },
  sacks: { name: 'Weighted Sleep Sacks', emoji: '🛌', desc: 'Crib transfers wobble a lot less.' },
  pacis: { name: 'Pacifier Bandolier', emoji: '🍭', desc: 'Crying babies calm down faster and get upset slower.' },
  script: {
    name: "Rival's Customer Script",
    emoji: '📜',
    desc: 'Shows the best reply to rude parents, and their patience lasts longer.',
  },
  truck: { name: 'Hand Truck', emoji: '🛒', desc: 'One person can unpack deliveries, and they hold more supplies.' },
  onesies: { name: 'Blowout-Proof Onesies', emoji: '🩲', desc: 'Fewer blowouts, and dirty diapers leak less.' },
  espresso: { name: 'Industrial Espresso', emoji: '☕', desc: 'Every hold-to-do chore goes 20% faster.' },
  puffs: { name: 'Gourmet Organic Puffs', emoji: '🥨', desc: 'Babies get hungry 25% slower.' },
  nightlight: { name: 'Hypno Night-Light', emoji: '🌙', desc: 'Babies fall asleep faster and nap longer.' },
  sign: { name: 'Express Lane Sign', emoji: '🪧', desc: 'Parents in line lose patience 30% slower.' },
} as const;

export type ItemId = keyof typeof ITEMS;

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export const MAX_LEVEL = 3;

export function level(items: Partial<Record<ItemId, number>>, id: ItemId): number {
  return Math.min(MAX_LEVEL, items[id] ?? 0);
}
