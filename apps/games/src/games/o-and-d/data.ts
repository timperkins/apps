// O&D numbers, all in one place so they're easy to tweak.
export const TS = 32; // pixels per tile
export const TOWN_W = 64; // tiles wide before the gate
export const FULL_W = 112; // tiles wide once the Far Side is open
export const MAP_H = 46;
export const GATE_X = 64; // the wall + gate column between town and the Far Side

export const PLAYER_R = 10;
export const TANK_R = 20;
export const WALK = 150;
export const RUN = 205;
export const TANK_SPEED = 170;
export const STAMINA_MAX = 3; // seconds of running

export const MAX_HEARTS = 5;
export const HEART_REGEN = 14; // seconds per heart back

export const STEALER_COUNT = 6;
export const STEALER_WANDER = 70;
export const STEALER_STALK = 118;
export const STEALER_FLEE = 150;
export const STEAL_SHARE = 0.15; // takes 15% of your money (at least $5)
export const STEAL_CAP = 60; // but never more than this in one go (2x once they're smarter)
export const SMART_MULT = 2; // "2x more smart and harder" once you work in a tank

export const COP_COUNT = 5;
export const COP_PATROL = 80;
export const COP_CHASE = 172;
export const COP_SEE = 8 * TS; // cops see a stealer hurt you from this far away

export const CATCH_REWARD = 25;
export const FAR_CATCH_REWARD = 50;
export const PAY_PER_ACTIVE_SEC = 0.2; // shift pay: $1 per 5 active seconds

export const BREAKOUT_TIME = 45;
export const LIGHT_R = 3.2 * TS; // searchlight reach on the breakout course
export const COPS_CHASE_TIME = 25;
export const CHASE_FINE = 0.3;
export const FINE_CAP = 150;

// Cop job rewards: every 5 minutes of active work (Tim's page).
export const SHIRT_AT = 5 * 60;
export const GEAR_AT = 10 * 60;
export const TANK_AT = 15 * 60;

export const SAVE_KEY = 'o-and-d-save-v1';
