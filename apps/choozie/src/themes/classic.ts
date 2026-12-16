import { COUNTDOWN_MS } from '../game/machine'
import { sounds } from '../audio/sound'
import { Renderer } from '../render/renderer'
import type { Theme } from './types'

const TAUNT_SOUND_DELAY_MS = 900

let wompRound = 0

export const classicTheme: Theme = {
  id: 'classic',
  name: 'Classic',
  background: '#1a0b2e',
  countdownMs: COUNTDOWN_MS,
  eliminationMs: 0,
  eliminationLeadMs: 0,
  preload: [],
  createRenderer: (canvas) => new Renderer(canvas),
  onEvent(e) {
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'tick') sounds.tick(e.index)
    else if (e.type === 'chosen') sounds.chosen()
  },
  update(game, now) {
    if (game.result && game.round !== wompRound && now - game.result.revealAt >= TAUNT_SOUND_DELAY_MS) {
      wompRound = game.round
      sounds.womp()
    }
  },
}
