// Blocks (Tim's page: "Make a new game called Blocks. It should be like Steal except you don't fight, you
// survive. You don't get slow when destroyed but you DROP 1 item from your inventory.")
// It is Steal!'s world and code in survive mode (steal/sim.ts `survive`), run inside 2p Games so it gets the
// same lobby, hosting, QR code and code joining, and bots. Up to 6 players.
import type { GameModule } from '../types';
import { mount2p } from '../2p-games/index';

const game: GameModule = {
  mount: (root, opts) => mount2p(root, opts, 'blocks'),
};
export default game;
