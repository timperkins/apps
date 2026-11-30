// Steal! has its own card in the hub, but it runs inside 2p Games so it gets the same lobby,
// hosting, joining and bots as Bed Wars.
import type { GameModule } from '../types';
import { mount2p } from '../2p-games/index';

const game: GameModule = {
  mount: (root, opts) => mount2p(root, opts, 'steal'),
};
export default game;
