import type { Topping } from './game';
import { pizzaImg } from '../../../shared/icons';

/** A pizza seen from above. `bake` 0 is raw dough with grated cheese, 1 is out of the oven. */
export function pizzaPicture(toppings: readonly Topping[], opts: { bake?: number; burnt?: boolean } = {}): string {
  return pizzaImg(toppings, opts.bake ?? 1, opts.burnt ?? false);
}
