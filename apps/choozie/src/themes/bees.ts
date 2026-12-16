import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { eliminationTime } from '../render/base'
import { BEE_LEAD_MS, BeesRenderer } from '../render/bees'
import type { Theme } from './types'

const STINGS = Array.from({ length: 4 }, (_, i) => `/sounds/bees/sting-${i + 1}.mp3`)
const BUZZES = Array.from({ length: 4 }, (_, i) => `/sounds/bees/buzz-${i + 1}.mp3`)
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/bees/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/bees/background-loop.mp3'
/** How long before a sting the bee's dive is heard. */
const BUZZ_LEAD_MS = 600

const pick = (list: readonly string[], i: number) => list[i % list.length]

let buzzRound = -1
let buzzesPlayed = 0
let stingOffset = 0

export const beesTheme: Theme = {
  id: 'bees',
  name: 'Bees',
  background: '#f7e6a6',
  // No countdown ring. The round is decided a little before the first sting so the bee
  // can dive in; that sting still lands 2-3 s after the last finger goes down.
  countdownMs: 2000 - BEE_LEAD_MS,
  countdownJitterMs: 1000,
  eliminationMs: 1000,
  eliminationJitterMs: 1000,
  eliminationLeadMs: BEE_LEAD_MS,
  music: MUSIC,
  musicGain: 0.4,
  preload: [...STINGS, ...BUZZES, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new BeesRenderer(canvas),
  onEvent(e) {
    // No tick sounds: they'd give away when the bee is about to strike.
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'eliminate') {
      if (e.index === 0) stingOffset = Math.floor(Math.random() * STINGS.length)
      playSample(pick(STINGS, stingOffset + e.index), { gain: 0.9, rate: 0.95 + Math.random() * 0.1 })
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
  update(game, now) {
    // An angry buzz as the bee dives at each victim.
    const result = game.result
    if (!result) return
    if (buzzRound !== game.round) {
      buzzRound = game.round
      buzzesPlayed = 0
    }
    while (buzzesPlayed < result.eliminations.length && now >= eliminationTime(game, buzzesPlayed) - BUZZ_LEAD_MS) {
      playSample(pick(BUZZES, buzzesPlayed), { gain: 0.8, rate: 1 + Math.random() * 0.1 })
      buzzesPlayed++
    }
  },
}
