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
  /** Gap between knockouts; 0 picks the winner all at once. */
  eliminationMs: number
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
