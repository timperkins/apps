import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { eliminationTime } from '../render/base'
import { SPIDER_APPROACH_MS, SpidersRenderer } from '../render/spiders'
import type { Theme } from './types'

const ATTACKS = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/attack-${i + 1}.mp3`)
const SKITTERS = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/skitter-${i + 1}.mp3`)
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/spiders/background-loop.mp3'

const pick = (list: readonly string[], i: number) => list[i % list.length]

let skitterRound = -1
let skittersPlayed = 0
let attackOffset = 0

export const spidersTheme: Theme = {
  id: 'spiders',
  name: 'Spiders',
  background: '#0d0b18',
  eliminationMs: 1500,
  eliminationLeadMs: SPIDER_APPROACH_MS + 150,
  music: MUSIC,
  musicGain: 0.45,
  preload: [...ATTACKS, ...SKITTERS, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new SpidersRenderer(canvas),
  onEvent(e) {
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'tick') sounds.tick(e.index)
    else if (e.type === 'eliminate') {
      if (e.index === 0) attackOffset = Math.floor(Math.random() * ATTACKS.length)
      playSample(pick(ATTACKS, attackOffset + e.index))
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
  update(game, now) {
    // Skitter as each hunter starts its run in from the edge.
    const result = game.result
    if (!result) return
    if (skitterRound !== game.round) {
      skitterRound = game.round
      skittersPlayed = 0
    }
    while (skittersPlayed < result.eliminations.length && now >= eliminationTime(game, skittersPlayed) - SPIDER_APPROACH_MS) {
      playSample(pick(SKITTERS, skittersPlayed), { gain: 0.9, rate: 1.1 })
      skittersPlayed++
    }
  },
}
