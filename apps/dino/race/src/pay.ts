// Finishing a race pays coins into the Dino Roar hunt, which is saved on this device by ../../src/main.ts.

const SAVE_KEY = 'dino.save.v1';
const PAY = 50;

/** Pays for finishing a level (from 0): later levels pay more. Says how many coins, or 0 if they couldn't be saved. */
export function payHunt(level: number): number {
  const coins = PAY + level * 25;
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as { coins?: number };
    save.coins = (typeof save.coins === 'number' ? save.coins : 0) + coins;
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return coins;
  } catch {
    return 0;
  }
}
