// Messages between the host (whose device runs the game) and the devices that joined (up to 7).
import type { PlayerPose, Snapshot, UpgradeId } from '../game';

/** Joined device to host: where its player is (many times a second, unreliable) or an upgrade to buy. */
export type GuestMessage = { t: 'me'; pose: PlayerPose } | { t: 'buy'; id: UpgradeId };

/** Host to joined device, over the reliable channel. */
export type HostMessage = { t: 'state'; s: Snapshot } | { t: 'bye' } | { t: 'full' };

export const INPUT_CHANNEL = 'input';
export const CONTROL_CHANNEL = 'control';
