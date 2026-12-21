import type { DecorId } from '../game/decor';
import type { ItemId } from '../game/items';
import type { GameState } from '../game/types';

// Player to host.
export type ClientMessage =
  | { t: 'hello'; name: string; interview: string }
  | { t: 'in'; mx: number; my: number; use: boolean }
  | { t: 'grab' }
  | { t: 'mini'; id: number; ok: boolean; choice: number }
  | { t: 'ready' }
  | { t: 'vote'; decor: DecorId }
  | { t: 'steal'; item: ItemId };

// Host to player: the whole game state, several times a second.
export type HostMessage = { t: 'state'; s: GameState };

export const CHANNEL = 'game';
