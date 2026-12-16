import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { StinkyRenderer } from '../render/stinky'
import type { Theme } from './types'

const FARTS = Array.from({ length: 8 }, (_, i) => `/sounds/stinky/fart-${i + 1}.mp3`)
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/stinky/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/stinky/tuba-loop.mp3'

let order: string[] = []
let orderRound = -1

export const stinkyTheme: Theme = {
  id: 'stinky',
  name: 'Stinky',
  background: '#26300f',
  eliminationMs: 1150,
  eliminationLeadMs: 500,
  music: MUSIC,
  musicGain: 0.35,
  preload: [...FARTS, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new StinkyRenderer(canvas),
  onEvent(e, game) {
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'tick') sounds.tick(e.index)
    else if (e.type === 'eliminate') {
      // A fresh shuffle each round so every knockout gets its own fart.
      if (orderRound !== game.round) {
        order = [...FARTS].sort(() => Math.random() - 0.5)
        orderRound = game.round
      }
      playSample(order[e.index % order.length], { rate: 0.92 + Math.random() * 0.2 })
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
}
