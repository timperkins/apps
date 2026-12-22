// Cosmetic upgrades the team picks each night, so Tiny Tots goes from sad to stylish by day 7.
export const DECOR = {
  paneling: { name: 'Wood-paneled walls', emoji: '🪵', desc: 'Warm honey wood on every wall.' },
  hardwood: { name: 'Rich walnut floors', emoji: '🟫', desc: 'Deep, glossy walnut floorboards.' },
  sofa: { name: 'Orange retro sofa', emoji: '🛋️', desc: 'A long orange sofa and a teal ottoman for the parents.' },
  chandelier: { name: 'Petal chandelier', emoji: '🌼', desc: 'A huge glowing flower lamp. Very fancy.' },
  plants: { name: 'Jungle of plants', emoji: '🪴', desc: 'Big leafy plants in painted pots.' },
  art: { name: 'Statement painting', emoji: '🖼️', desc: 'A giant abstract painting and brass wall lamps.' },
  rug: { name: 'Retro lounge rug', emoji: '🟧', desc: 'Swap the alphabet rug for a groovy mid-century one.' },
  lamps: { name: 'Glowing floor lamps', emoji: '💡', desc: 'Sculptural lamps that bathe the room in golden light.' },
  shelves: { name: 'Built-in bookshelves', emoji: '📚', desc: 'Shelves of books, trophies and a goldfish.' },
} as const;

export type DecorId = keyof typeof DECOR;
export const DECOR_IDS = Object.keys(DECOR) as DecorId[];
