import type { Game, GameEvent } from '../game/machine'

export interface ThemeRenderer {
  resize(): void
  draw(game: Game, now: number): void
}

export interface Theme {
  id: string
  name: string
  /** Page background and PWA theme color while this theme is showing. */
  background: string
  /** Shortest countdown before the pick. */
  countdownMs: number
  /** Random extra countdown, from 0 up to this, so nobody knows when it ends. */
  countdownJitterMs?: number
  /** Shortest gap between knockouts; 0 picks the winner all at once. */
  eliminationMs: number
  /** Random extra time per gap, from 0 up to this. */
  eliminationJitterMs?: number
  /** Pause between the countdown ending and the first knockout. */
  eliminationLeadMs: number
  /** Looping background track, if any. */
  music?: string
  musicGain?: number
  /** Audio clips to fetch ahead of time. */
  preload: readonly string[]
  createRenderer(canvas: HTMLCanvasElement): ThemeRenderer
  /** Play sounds for game events. */
  onEvent(event: GameEvent, game: Game, now: number): void
  /** Per-frame hook for sounds that aren't tied to a game event. */
  update?(game: Game, now: number): void
}
