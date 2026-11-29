// Profile items bought with O-Bucks. Ids are stored on the profile, so never rename one.

export const CURRENCY = 'O-Bucks';
export const COIN = '🪙';

export type ItemKind = 'avatar' | 'color' | 'badge';

export interface Item {
  id: string;
  kind: ItemKind;
  name: string;
  price: number;
  /** avatar: the emoji. color: a CSS color or gradient. badge: the emoji shown after the name. */
  look: string;
}

export const ITEMS: Item[] = [
  { id: 'av-smile', kind: 'avatar', name: 'Smiley', price: 0, look: '🙂' },
  { id: 'av-cat', kind: 'avatar', name: 'Cat', price: 5, look: '🐱' },
  { id: 'av-dog', kind: 'avatar', name: 'Dog', price: 5, look: '🐶' },
  { id: 'av-chicken', kind: 'avatar', name: 'Chicken', price: 10, look: '🐔' },
  { id: 'av-robot', kind: 'avatar', name: 'Robot', price: 15, look: '🤖' },
  { id: 'av-ninja', kind: 'avatar', name: 'Ninja', price: 20, look: '🥷' },
  { id: 'av-alien', kind: 'avatar', name: 'Alien', price: 25, look: '👽' },
  { id: 'av-knight', kind: 'avatar', name: 'Knight', price: 30, look: '🛡️' },
  { id: 'av-unicorn', kind: 'avatar', name: 'Unicorn', price: 40, look: '🦄' },
  { id: 'av-dragon', kind: 'avatar', name: 'Dragon', price: 60, look: '🐉' },
  { id: 'av-crown', kind: 'avatar', name: 'King', price: 100, look: '🤴' },

  { id: 'col-plain', kind: 'color', name: 'Cream', price: 0, look: '#fbeedd' },
  { id: 'col-sky', kind: 'color', name: 'Sky blue', price: 5, look: '#7cc8ff' },
  { id: 'col-lime', kind: 'color', name: 'Lime', price: 5, look: '#9be86b' },
  { id: 'col-pink', kind: 'color', name: 'Pink', price: 10, look: '#ff8fc8' },
  { id: 'col-fire', kind: 'color', name: 'Fire', price: 20, look: 'linear-gradient(90deg,#ffdd55,#ff6a2a)' },
  { id: 'col-gold', kind: 'color', name: 'Gold', price: 30, look: 'linear-gradient(90deg,#fff1a8,#e3a821)' },
  { id: 'col-rainbow', kind: 'color', name: 'Rainbow', price: 50, look: 'linear-gradient(90deg,#ff5d5d,#ffb84d,#fff35c,#6bea6b,#5db8ff,#b77bff)' },

  { id: 'bd-none', kind: 'badge', name: 'No badge', price: 0, look: '' },
  { id: 'bd-star', kind: 'badge', name: 'Star', price: 5, look: '⭐' },
  { id: 'bd-fire', kind: 'badge', name: 'Fire', price: 10, look: '🔥' },
  { id: 'bd-lightning', kind: 'badge', name: 'Lightning', price: 15, look: '⚡' },
  { id: 'bd-diamond', kind: 'badge', name: 'Diamond', price: 30, look: '💎' },
  { id: 'bd-trophy', kind: 'badge', name: 'Trophy', price: 50, look: '🏆' },
];

export const FREE_ITEMS = ITEMS.filter((i) => i.price === 0).map((i) => i.id);
export const itemById = (id: string | undefined) => ITEMS.find((i) => i.id === id);
export const DEFAULT_EQUIP: Record<ItemKind, string> = { avatar: 'av-smile', color: 'col-plain', badge: 'bd-none' };
