import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { eliminationTime } from '../render/base'
import { SPIDER_LEAD_MS, SpidersRenderer } from '../render/spiders'
import type { Theme } from './types'

const BITES = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/bite-${i + 1}.mp3`)
const SKITTERS = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/skitter-${i + 1}.mp3`)
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/spiders/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/spiders/background-loop.mp3'
/** How long before a bite the spider's charge is heard. */
const SKITTER_LEAD_MS = 500

const pick = (list: readonly string[], i: number) => list[i % list.length]

let skitterRound = -1
let skittersPlayed = 0
let biteOffset = 0

export const spidersTheme: Theme = {
  id: 'spiders',
  name: 'Spiders',
  background: '#b3abc6',
  // No countdown ring. The round is decided a little before the first bite so the spider
  // can charge in; that bite still lands 2-3 s after the last finger goes down.
  countdownMs: 2000 - SPIDER_LEAD_MS,
  countdownJitterMs: 1000,
  eliminationMs: 1000,
  eliminationJitterMs: 1000,
  eliminationLeadMs: SPIDER_LEAD_MS,
  music: MUSIC,
  musicGain: 0.45,
  preload: [...BITES, ...SKITTERS, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new SpidersRenderer(canvas),
  onEvent(e) {
    // No tick sounds: they'd give away when the spider is about to strike.
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'eliminate') {
      if (e.index === 0) biteOffset = Math.floor(Math.random() * BITES.length)
      playSample(pick(BITES, biteOffset + e.index), { gain: 0.8, rate: 0.95 + Math.random() * 0.1 })
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
  update(game, now) {
    // Skitter as the spider charges at each victim.
    const result = game.result
    if (!result) return
    if (skitterRound !== game.round) {
      skitterRound = game.round
      skittersPlayed = 0
    }
    while (skittersPlayed < result.eliminations.length && now >= eliminationTime(game, skittersPlayed) - SKITTER_LEAD_MS) {
      playSample(pick(SKITTERS, skittersPlayed), { gain: 0.9, rate: 1.15 })
      skittersPlayed++
    }
  },
}
